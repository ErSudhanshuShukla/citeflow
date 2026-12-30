import { NextRequest } from "next/server";
import { auth } from "@/auth";
import {
  createTextStream,
  resolveOrCreateChat,
  saveAssistantReply,
} from "@/lib/chatStream";
import { getServerEnv } from "@/lib/env";
import {
  ExternalServiceError,
  UnauthorizedError,
  handleApiError,
} from "@/lib/errors";
import { logger } from "@/lib/logger";
import { OWNER_SYSTEM_INFO, isOwnerQuery } from "@/lib/owner";
import {
  applySlidingWindow,
  buildRagSystemContext,
  retrieveTopChunks,
} from "@/lib/rag";
import { connectDB } from "@/lib/mongodb";
import { assertRateLimit } from "@/lib/rateLimit";
import { chatRequestSchema, parseOrThrow } from "@/lib/validators";
import KnowledgeDoc from "@/models/Document";
import { FREEAI_MODELS } from "@/types/chat";

const DEFAULT_SYSTEM_PROMPT = "You are a helpful, concise assistant.";
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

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

// Server-only chat endpoint (keeps FREEAI_API_KEY and system prompt off the client)
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      throw new UnauthorizedError("Please sign in with Google to use CiteFlow.");
    }

    const userId = session.user.id;
    await assertRateLimit(userId);

    const env = getServerEnv();
    const rawBody = await req.json().catch(() => null);
    const body = parseOrThrow(chatRequestSchema, rawBody);

    const model = body.model || env.FREEAI_MODEL;
    const latestMessage = body.messages[body.messages.length - 1];
    const contextMessages = applySlidingWindow(body.messages);

    let systemContent = isOwnerQuery(body.messages)
      ? `${DEFAULT_SYSTEM_PROMPT}\n\n${OWNER_SYSTEM_INFO}`
      : DEFAULT_SYSTEM_PROMPT;

    // Retrieve top matching note/document chunks for citation-backed RAG answers
    if (body.temporary !== true && latestMessage.role === "user") {
      try {
        await connectDB();
        const docs = await KnowledgeDoc.find({ userId })
          .select("_id title chunks")
          .limit(30)
          .lean();

        const hits = retrieveTopChunks(
          latestMessage.content,
          docs.map((d) => ({
            id: d._id.toString(),
            title: d.title,
            chunks: d.chunks,
          }))
        );

        const ragBlock = buildRagSystemContext(hits);
        if (ragBlock) {
          systemContent = `${systemContent}\n\n${ragBlock}`;
        }
      } catch (ragErr) {
        logger.warn("RAG retrieval skipped due to error", { error: ragErr });
      }
    }

    const activeChatId =
      body.temporary === true
        ? null
        : await resolveOrCreateChat({
            chatId: body.chatId,
            userId,
            model,
            latestMessage,
          });

    const { response: upstream, usedModel } = await fetchUpstreamWithFallback({
      baseUrl: env.FREEAI_BASE_URL,
      apiKey: env.FREEAI_API_KEY,
      preferredModel: model,
      messages: [{ role: "system", content: systemContent }, ...contextMessages],
      signal: req.signal,
    });

    const headers: Record<string, string> = {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Model-Used": usedModel,
    };
    if (activeChatId) headers["X-Chat-Id"] = activeChatId;

    const isSSE =
      (upstream.headers.get("content-type") || "").includes(
        "text/event-stream"
      ) && Boolean(upstream.body);

    if (!isSSE || !upstream.body) {
      const data = await upstream.json();
      const reply: string =
        data?.choices?.[0]?.message?.content ?? "No reply received.";
      if (activeChatId) await saveAssistantReply(activeChatId, userId, reply);
      return new Response(reply, { headers });
    }

    const stream = createTextStream({
      upstreamBody: upstream.body,
      signal: req.signal,
      onComplete: async (fullText) => {
        if (activeChatId) {
          await saveAssistantReply(activeChatId, userId, fullText);
        }
      },
    });

    return new Response(stream, { headers });
  } catch (err) {
    if (req.signal.aborted) return new Response(null, { status: 499 });
    return handleApiError(err, { route: "/api/chat" });
  }
}
