import { NextRequest, after } from "next/server";
import { runCiteFlowAgent } from "@/agent/graph";
import { sanitizeOutputText } from "@/agent/guardrails";
import {
  createTextStream,
  persistCompletedTurn,
} from "@/lib/ai/chatStream";
import { freeAiChatStreamWithFallback } from "@/lib/ai/freeai";
import { getServerEnv } from "@/lib/core/env";
import { ExternalServiceError, handleApiError } from "@/lib/core/errors";
import { logger } from "@/lib/core/logger";
import { applySlidingWindow } from "@/lib/ai/rag";
import {
  assertRateLimit,
  consumeDailyQuota,
  getQuotaKey,
  isAdminEmail,
} from "@/lib/security/rateLimit";
import { requireUser } from "@/lib/security/routeAuth";
import { chatRequestSchema, parseOrThrow } from "@/lib/security/validators";
import {
  FREEAI_MODELS,
  type AgentStep,
  type SourceCitation,
} from "@/types/chat";

type StreamEvent =
  | { type: "meta"; chatId?: string; model?: string; sources?: SourceCitation[] }
  | { type: "step"; step: AgentStep }
  | { type: "token"; text: string }
  | { type: "error"; error: string };

// Server-only chat endpoint: runs LangGraph agent + LangSmith tracing and streams NDJSON events
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(
      "Please sign in with Google to use CiteFlow."
    );
    const userId = user.id;
    const quotaKey = getQuotaKey(user.email, userId);
    const isAdmin = isAdminEmail(user.email);

    if (!isAdmin) {
      await assertRateLimit(quotaKey);
    }

    const env = getServerEnv();
    const rawBody = await req.json().catch(() => null);
    const body = parseOrThrow(chatRequestSchema, rawBody);

    // Charge daily quota only after request validation so malformed payloads don't waste credits
    const usage: { remaining: number; limit: number } | null = isAdmin
      ? null
      : await consumeDailyQuota(quotaKey);

    const model = body.model || env.FREEAI_MODEL;
    const latestMessage = body.messages[body.messages.length - 1];
    const isTemporary = body.temporary === true;
    let activeChatId: string | null = isTemporary ? null : (body.chatId ?? null);
    let turnSaved = false;
    let clientCancelled = false;
    const isAborted = () => clientCancelled || req.signal.aborted;
    const streamAbort = new AbortController();
    req.signal.addEventListener("abort", () => streamAbort.abort(), {
      once: true,
    });

    const sendRef: { current: ((event: StreamEvent) => void) | null } = {
      current: null,
    };

    // Save BOTH user prompt and assistant reply atomically ONLY on clean completion
    const persistTurn = async (
      assistantContent: string,
      sanitizedUserText?: string
    ) => {
      if (isTemporary || isAborted() || turnSaved) return;
      turnSaved = true;
      const savedId = await persistCompletedTurn({
        chatId: activeChatId,
        userId,
        model,
        latestMessage,
        assistantContent,
        replaceFromIndex: body.replaceFromIndex,
        sanitizedUserMessage: sanitizedUserText,
        scheduleBackground: (task) => after(task),
      });
      if (savedId) {
        activeChatId = savedId;
        sendRef.current?.({ type: "meta", chatId: savedId });
      }
    };

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      cancel() {
        clientCancelled = true;
        streamAbort.abort();
      },
      async start(controller) {
        const send = (event: StreamEvent) => {
          if (isAborted()) return;
          try {
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          } catch {
            // Client already disconnected
          }
        };
        sendRef.current = send;

        try {
          if (activeChatId) send({ type: "meta", chatId: activeChatId });

          // 1. Run LangGraph agent (input_guard -> router -> tools -> Corrective RAG -> prompt)
          const agent = await runCiteFlowAgent({
            messages: body.messages,
            userId,
            temporary: isTemporary,
            activeChatId,
            onStep: (step) => send({ type: "step", step }),
          });

          // If input guardrail blocked the request, return refusal without calling the LLM
          if (agent.blockedMessage) {
            send({ type: "token", text: agent.blockedMessage });
            await persistTurn(agent.blockedMessage);
            return;
          }

          const contextMessages = applySlidingWindow(agent.sanitizedMessages);

          // Send matched RAG source snippets for clickable [1], [2] citation pills
          if (agent.ragChunks.length > 0) {
            send({
              type: "meta",
              sources: agent.ragChunks.map((chunk) => ({
                number: chunk.sourceNumber,
                title: chunk.docTitle,
                snippet: chunk.text,
              })),
            });
          }

          // 2. Stream via FreeAI (auto-fallback on 429/5xx)
          const genStartedAt = Date.now();
          send({
            type: "step",
            step: {
              id: "generate",
              label: "Writing answer",
              status: "running",
            },
          });

          const { response: upstream, usedModel } =
            await freeAiChatStreamWithFallback({
              baseUrl: env.FREEAI_BASE_URL,
              apiKey: env.FREEAI_API_KEY,
              preferredModel: model,
              messages: [
                { role: "system", content: agent.systemPrompt },
                ...contextMessages,
              ],
              signal: streamAbort.signal,
            });

          send({ type: "meta", model: usedModel });

          const sanitizedUserText =
            agent.sanitizedMessages[agent.sanitizedMessages.length - 1]?.content;

          const isSSE =
            (upstream.headers.get("content-type") || "").includes(
              "text/event-stream"
            ) && Boolean(upstream.body);

          if (!isSSE || !upstream.body) {
            const data = await upstream.json();
            const reply: string = sanitizeOutputText(
              data?.choices?.[0]?.message?.content ?? "No reply received."
            );
            send({ type: "token", text: reply });
            await persistTurn(reply, sanitizedUserText);
          } else {
            const textStream = createTextStream({
              upstreamBody: upstream.body,
              signal: streamAbort.signal,
              onComplete: async (fullText) => {
                await persistTurn(sanitizeOutputText(fullText), sanitizedUserText);
              },
            });

            const reader = textStream.getReader();
            const decoder = new TextDecoder();
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              const text = sanitizeOutputText(
                decoder.decode(value, { stream: true })
              );
              if (text) send({ type: "token", text });
            }
            const trailing = sanitizeOutputText(decoder.decode());
            if (trailing) send({ type: "token", text: trailing });
          }

          const usedLabel =
            FREEAI_MODELS.find((m) => m.id === usedModel)?.label ?? usedModel;

          send({
            type: "step",
            step: {
              id: "generate",
              label: "Wrote answer",
              detail: usedLabel + (usedModel !== model ? " (fallback)" : ""),
              status: "done",
              durationMs: Date.now() - genStartedAt,
            },
          });
        } catch (err) {
          if (!isAborted()) {
            logger.error("Chat stream error", { error: err });
            send({
              type: "error",
              error:
                err instanceof ExternalServiceError
                  ? "AI service is busy right now. Please try again."
                  : "Something went wrong while generating the response.",
            });
          }
        } finally {
          try {
            controller.close();
          } catch {
            // Stream may already be closed after client disconnect
          }
        }
      },
    });

    const headers: Record<string, string> = {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    };
    if (usage) {
      headers["X-Daily-Remaining"] = String(usage.remaining);
      headers["X-Daily-Limit"] = String(usage.limit);
    } else {
      headers["X-Daily-Unlimited"] = "true";
    }
    if (activeChatId) headers["X-Chat-Id"] = activeChatId;

    return new Response(stream, { headers });
  } catch (err) {
    if (req.signal.aborted) return new Response(null, { status: 499 });
    return handleApiError(err, { route: "/api/chat" });
  }
}
