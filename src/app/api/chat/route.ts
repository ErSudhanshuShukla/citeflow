import { NextRequest } from "next/server";
import { runCiteFlowAgent } from "@/lib/agent/graph";
import { sanitizeOutputText } from "@/lib/agent/guardrails";
import {
  createTextStream,
  resolveOrCreateChat,
  rollbackAbortedTurn,
  saveAssistantReply,
} from "@/lib/chatStream";
import { getServerEnv } from "@/lib/env";
import { ExternalServiceError, handleApiError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { applySlidingWindow } from "@/lib/rag";
import {
  assertRateLimit,
  consumeDailyQuota,
  getQuotaKey,
  isAdminEmail,
} from "@/lib/rateLimit";
import { requireUser } from "@/lib/routeAuth";
import { chatRequestSchema, parseOrThrow } from "@/lib/validators";
import {
  FREEAI_MODELS,
  type AgentStep,
  type SourceCitation,
} from "@/types/chat";

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

type StreamEvent =
  | { type: "meta"; chatId?: string; model?: string; sources?: SourceCitation[] }
  | { type: "step"; step: AgentStep }
  | { type: "token"; text: string }
  | { type: "error"; error: string };

// Try the requested model first, then fall back to the other free models on transient failures
async function fetchUpstreamWithFallback({
  baseUrl,
  apiKey,
  preferredModel,
  messages,
  signal,
}: {
  baseUrl: string;
  apiKey: string;
  preferredModel: string;
  messages: { role: string; content: string }[];
  signal: AbortSignal;
}) {
  const candidates = [
    preferredModel,
    ...FREEAI_MODELS.map((m) => m.id).filter((id) => id !== preferredModel),
  ];

  let lastStatus = 502;
  let lastErrorText = "Upstream AI service unavailable.";

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, stream: true, messages }),
      signal,
    });

    if (response.ok) {
      if (i > 0) {
        logger.info("Fell back to alternate FreeAI model", {
          preferredModel,
          usedModel: model,
        });
      }
      return { response, usedModel: model };
    }

    lastStatus = response.status;
    lastErrorText = await response.text();

    if (!RETRYABLE_STATUSES.has(response.status)) break;

    logger.warn("FreeAI model busy, trying fallback", {
      model,
      status: response.status,
    });
  }

  throw new ExternalServiceError(
    `FreeAI API error (${lastStatus}): ${lastErrorText}`,
    lastStatus
  );
}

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

    const chatTurn =
      body.temporary === true
        ? null
        : await resolveOrCreateChat({
            chatId: body.chatId,
            userId,
            model,
            latestMessage,
            replaceFromIndex: body.replaceFromIndex,
          });
    const activeChatId = chatTurn?.chatId ?? null;
    let assistantSaved = false;

    const persistReply = async (content: string) => {
      if (!activeChatId || req.signal.aborted || assistantSaved) return;
      assistantSaved = true;
      await saveAssistantReply(
        activeChatId,
        userId,
        content,
        latestMessage.role === "user" ? latestMessage.content : undefined
      );
    };

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: StreamEvent) => {
          if (req.signal.aborted) return;
          try {
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          } catch {
            // Client already disconnected
          }
        };

        try {
          if (activeChatId) send({ type: "meta", chatId: activeChatId });

          // 1. Run LangGraph agent (input_guard -> router -> tools -> Corrective RAG -> prompt)
          const agent = await runCiteFlowAgent({
            messages: body.messages,
            userId,
            temporary: body.temporary === true,
            activeChatId,
            onStep: (step) => send({ type: "step", step }),
          });

          // If input guardrail blocked the request, return refusal without calling the LLM
          if (agent.blockedMessage) {
            send({ type: "token", text: agent.blockedMessage });
            await persistReply(agent.blockedMessage);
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

          // 2. Stream LLM response using existing fallback logic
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
            await fetchUpstreamWithFallback({
              baseUrl: env.FREEAI_BASE_URL,
              apiKey: env.FREEAI_API_KEY,
              preferredModel: model,
              messages: [
                { role: "system", content: agent.systemPrompt },
                ...contextMessages,
              ],
              signal: req.signal,
            });

          send({ type: "meta", model: usedModel });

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
            await persistReply(reply);
          } else {
            const textStream = createTextStream({
              upstreamBody: upstream.body,
              signal: req.signal,
              onComplete: async (fullText) => {
                await persistReply(sanitizeOutputText(fullText));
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
          if (!req.signal.aborted) {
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
          // If the user clicked Stop before reply finished saving, roll back the prompt too
          if (req.signal.aborted && !assistantSaved) {
            await rollbackAbortedTurn({
              turn: chatTurn,
              userId,
              latestMessage,
            });
          }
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
