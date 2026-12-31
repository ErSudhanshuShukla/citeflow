import mongoose from "mongoose";
import {
  MAX_MEMORIES_PER_USER,
  extractMemoriesWithLLM,
} from "@/lib/ai/memory";
import { freeAiChatCompletion } from "@/lib/ai/freeai";
import { connectDB } from "@/lib/core/mongodb";
import { logger } from "@/lib/core/logger";
import Chat from "@/models/Chat";
import User from "@/models/User";
import type { ChatMessage } from "@/types/chat";

const MAX_CHAT_TITLE_LENGTH = 32;

// Short sidebar title derived from the first user prompt (word-boundary aware)
export function createChatTitle(firstPrompt: string): string {
  const clean = firstPrompt.replace(/\s+/g, " ").trim();
  if (!clean) return "New chat";
  if (clean.length <= MAX_CHAT_TITLE_LENGTH) return clean;
  const sliced = clean.slice(0, MAX_CHAT_TITLE_LENGTH);
  const lastSpace = sliced.lastIndexOf(" ");
  const short = lastSpace >= 16 ? sliced.slice(0, lastSpace) : sliced;
  return `${short.trim()}...`;
}

export interface ResolvedChatTurn {
  chatId: string;
  createdNew: boolean;
  previousTitle?: string;
  previousMessages?: ChatMessage[];
}

// Pure helper: keeps messages before `replaceFromIndex` and appends the edited prompt
export function replaceMessagesFromIndex(
  existing: ChatMessage[],
  replaceFromIndex: number,
  latestMessage: ChatMessage
): ChatMessage[] {
  const safeIndex = Math.max(0, Math.min(replaceFromIndex, existing.length));
  return [...existing.slice(0, safeIndex), latestMessage];
}

// Find an existing chat owned by the user or auto-create a new one before streaming.
// When `replaceFromIndex` is provided (Edit & resend), truncates older DB messages from that index.
export async function resolveOrCreateChat({
  chatId,
  userId,
  model,
  latestMessage,
  replaceFromIndex,
}: {
  chatId?: string | null;
  userId: string;
  model: string;
  latestMessage: ChatMessage;
  replaceFromIndex?: number;
}): Promise<ResolvedChatTurn | null> {
  try {
    await connectDB();

    if (chatId && mongoose.isValidObjectId(chatId)) {
      const isEdit =
        typeof replaceFromIndex === "number" && replaceFromIndex >= 0;
      const existing = await Chat.findOne({ _id: chatId, userId }).select(
        isEdit ? "_id title messages" : "_id title"
      );

      if (existing) {
        if (isEdit) {
          const previousMessages = existing.messages.map((m) => ({
            role: m.role,
            content: m.content,
          }));
          const nextMessages = replaceMessagesFromIndex(
            previousMessages,
            replaceFromIndex,
            latestMessage
          );
          const $set: {
            model: string;
            messages: ChatMessage[];
            title?: string;
            summary?: string;
          } = { model, messages: nextMessages };
          if (
            (replaceFromIndex === 0 || existing.title === "New chat") &&
            latestMessage.role === "user"
          ) {
            $set.title = createChatTitle(latestMessage.content);
          }
          if (replaceFromIndex === 0) $set.summary = "";
          await Chat.updateOne({ _id: existing._id, userId }, { $set });
          return {
            chatId: existing._id.toString(),
            createdNew: false,
            previousTitle: existing.title,
            previousMessages,
          };
        }

        const update: {
          $push: { messages: ChatMessage };
          $set: { model: string; title?: string };
        } = {
          $push: { messages: latestMessage },
          $set: { model },
        };

        if (existing.title === "New chat" && latestMessage.role === "user") {
          update.$set.title = createChatTitle(latestMessage.content);
        }

        await Chat.updateOne({ _id: existing._id, userId }, update);
        return {
          chatId: existing._id.toString(),
          createdNew: false,
          previousTitle: existing.title,
        };
      }
    }

    const created = await Chat.create({
      userId,
      title:
        latestMessage.role === "user"
          ? createChatTitle(latestMessage.content)
          : "New chat",
      model,
      messages: [latestMessage],
    });
    return { chatId: created._id.toString(), createdNew: true };
  } catch (err) {
    // Log DB issues without blocking the live AI response
    logger.error("Chat persistence error", { error: err, userId, chatId });
    return null;
  }
}

// Reverts the pending user turn in MongoDB when the user presses Stop / aborts streaming
export async function rollbackAbortedTurn({
  turn,
  userId,
  latestMessage,
}: {
  turn: ResolvedChatTurn | null;
  userId: string;
  latestMessage: ChatMessage;
}): Promise<void> {
  if (!turn) return;
  try {
    await connectDB();
    if (turn.createdNew) {
      await Chat.deleteOne({ _id: turn.chatId, userId });
      return;
    }

    if (turn.previousMessages) {
      await Chat.updateOne(
        { _id: turn.chatId, userId },
        {
          $set: {
            messages: turn.previousMessages,
            ...(turn.previousTitle ? { title: turn.previousTitle } : {}),
          },
        }
      );
      return;
    }

    const chat = await Chat.findOne({ _id: turn.chatId, userId }).select(
      "messages title"
    );
    if (!chat || chat.messages.length === 0) return;
    const last = chat.messages[chat.messages.length - 1];
    if (last.role === "user" && last.content === latestMessage.content) {
      await Chat.updateOne(
        { _id: turn.chatId, userId },
        {
          $pop: { messages: 1 },
          ...(turn.previousTitle ? { $set: { title: turn.previousTitle } } : {}),
        }
      );
    }
  } catch (err) {
    logger.warn("Failed to roll back aborted chat turn", {
      error: err,
      userId,
      chatId: turn.chatId,
    });
  }
}

async function refreshChatSummary(chatId: string, userId: string): Promise<void> {
  const chat = await Chat.findOne({ _id: chatId, userId })
    .select("summary messages")
    .lean();
  if (!chat || chat.messages.length < 2) return;

  const recent = chat.messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .slice(-8)
    .map(
      (m) =>
        `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 400)}`
    )
    .join("\n");

  const previous = chat.summary?.trim()
    ? `Previous summary:\n${chat.summary.trim()}\n\n`
    : "";

  const result = await freeAiChatCompletion({
    maxTokens: 160,
    temperature: 0.2,
    timeoutMs: 10_000,
    messages: [
      {
        role: "system",
        content:
          "Summarize the key facts, decisions, names, and topics from this conversation in 2-3 ultra-concise bullet points. Output only the bullets.",
      },
      {
        role: "user",
        content: `${previous}Recent messages:\n${recent}`,
      },
    ],
  });

  if (!result.ok) return;
  const summary = result.data.choices?.[0]?.message?.content?.trim().slice(0, 1000);
  if (!summary) return;

  await Chat.updateOne(
    { _id: chatId, userId },
    { $set: { summary } },
    { timestamps: false }
  );
}

async function refreshUserMemories(userId: string, userMessage: string): Promise<void> {
  const trimmed = userMessage.trim();
  if (trimmed.length < 6 || trimmed.includes("[REDACTED_")) return;

  const user = await User.findById(userId).select("memories");
  if (!user || user.memories.length >= MAX_MEMORIES_PER_USER) return;

  const existing = user.memories.map((m) => m.content);
  const candidates = await extractMemoriesWithLLM(trimmed, existing);
  if (candidates.length === 0) return;

  let added = 0;
  for (const candidate of candidates) {
    const exists = user.memories.some(
      (m) => m.content.toLowerCase() === candidate.toLowerCase()
    );
    if (!exists && user.memories.length < MAX_MEMORIES_PER_USER) {
      user.memories.push({
        id: crypto.randomUUID().slice(0, 12),
        content: candidate,
        createdAt: new Date(),
      });
      added += 1;
    }
  }

  if (added > 0) await user.save();
}

// Atomically saves BOTH the user prompt and completed assistant reply in one DB write.
// Called ONLY after streaming finishes cleanly — never before, so Stop/abort leaves zero DB trace.
export async function persistCompletedTurn({
  chatId,
  userId,
  model,
  latestMessage,
  assistantContent,
  replaceFromIndex,
  sanitizedUserMessage,
}: {
  chatId?: string | null;
  userId: string;
  model: string;
  latestMessage: ChatMessage;
  assistantContent: string;
  replaceFromIndex?: number;
  sanitizedUserMessage?: string;
}): Promise<string | null> {
  const trimmedReply = assistantContent.trim();
  if (!trimmedReply) return null;

  const assistantMessage: ChatMessage = {
    role: "assistant",
    content: trimmedReply,
  };

  try {
    await connectDB();
    let savedChatId: string | null = null;

    if (chatId && mongoose.isValidObjectId(chatId)) {
      const isEdit =
        typeof replaceFromIndex === "number" && replaceFromIndex >= 0;
      const existing = await Chat.findOne({ _id: chatId, userId }).select(
        isEdit ? "_id title messages" : "_id title"
      );

      if (existing) {
        if (isEdit) {
          const previousMessages = existing.messages.map((m) => ({
            role: m.role,
            content: m.content,
          }));
          const nextMessages = [
            ...replaceMessagesFromIndex(
              previousMessages,
              replaceFromIndex,
              latestMessage
            ),
            assistantMessage,
          ];
          const $set: {
            model: string;
            messages: ChatMessage[];
            title?: string;
            summary?: string;
          } = { model, messages: nextMessages };
          if (
            (replaceFromIndex === 0 || existing.title === "New chat") &&
            latestMessage.role === "user"
          ) {
            $set.title = createChatTitle(latestMessage.content);
          }
          if (replaceFromIndex === 0) $set.summary = "";
          await Chat.updateOne({ _id: existing._id, userId }, { $set });
          savedChatId = existing._id.toString();
        } else {
          const update: {
            $push: { messages: { $each: ChatMessage[] } };
            $set: { model: string; title?: string };
          } = {
            $push: { messages: { $each: [latestMessage, assistantMessage] } },
            $set: { model },
          };
          if (existing.title === "New chat" && latestMessage.role === "user") {
            update.$set.title = createChatTitle(latestMessage.content);
          }
          await Chat.updateOne({ _id: existing._id, userId }, update);
          savedChatId = existing._id.toString();
        }
      }
    }

    if (!savedChatId) {
      const created = await Chat.create({
        userId,
        title:
          latestMessage.role === "user"
            ? createChatTitle(latestMessage.content)
            : "New chat",
        model,
        messages: [latestMessage, assistantMessage],
      });
      savedChatId = created._id.toString();
    }

    void refreshChatSummary(savedChatId, userId).catch((err) => {
      logger.warn("Skipped chat summary refresh", {
        error: err,
        userId,
        chatId: savedChatId,
      });
    });

    if (sanitizedUserMessage) {
      void refreshUserMemories(userId, sanitizedUserMessage).catch((err) => {
        logger.warn("Skipped background memory extraction", {
          error: err,
          userId,
        });
      });
    }

    return savedChatId;
  } catch (err) {
    logger.error("Failed to persist completed chat turn", {
      error: err,
      userId,
      chatId,
    });
    return null;
  }
}

export async function saveAssistantReply(
  chatId: string,
  userId: string,
  content: string,
  latestUserMessage?: string
) {
  const trimmed = content.trim();
  if (!trimmed) return;

  try {
    await connectDB();
    await Chat.updateOne(
      { _id: chatId, userId },
      { $push: { messages: { role: "assistant", content: trimmed } } }
    );

    // Refresh concise AI chat summary in the background (0ms added to stream latency)
    void refreshChatSummary(chatId, userId).catch((err) => {
      logger.warn("Skipped chat summary refresh", { error: err, userId, chatId });
    });

    // Extract durable personal facts & preferences via FreeAI LLM in the background
    if (latestUserMessage) {
      void refreshUserMemories(userId, latestUserMessage).catch((err) => {
        logger.warn("Skipped background memory extraction", { error: err, userId });
      });
    }
  } catch (err) {
    logger.error("Failed to save assistant reply", { error: err, userId, chatId });
  }
}

// Converts an OpenAI-compatible SSE stream into plain-text deltas and saves only when finished (never on stop/abort)
export function createTextStream({
  upstreamBody,
  signal,
  onComplete,
}: {
  upstreamBody: ReadableStream<Uint8Array>;
  signal: AbortSignal;
  onComplete: (fullText: string) => Promise<void>;
}) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstreamBody.getReader();
  let cancelled = false;

  const closeQuietly = (controller: ReadableStreamDefaultController) => {
    try {
      controller.close();
    } catch {
      // Stream may already be closed or cancelled
    }
  };

  return new ReadableStream({
    async start(controller) {
      let buffer = "";
      let accumulated = "";
      let saved = false;

      const persistOnce = async () => {
        if (saved || cancelled || signal.aborted) return;
        saved = true;
        await onComplete(accumulated);
      };

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (cancelled || signal.aborted) {
            closeQuietly(controller);
            return;
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || !line.startsWith("data:")) continue;

            const payload = line.slice(5).trim();
            if (payload === "[DONE]") {
              await persistOnce();
              closeQuietly(controller);
              return;
            }

            try {
              const delta: string | undefined =
                JSON.parse(payload)?.choices?.[0]?.delta?.content;
              if (typeof delta === "string" && delta.length > 0) {
                accumulated += delta;
                controller.enqueue(encoder.encode(delta));
              }
            } catch {
              // Skip partial/malformed SSE JSON chunks
            }
          }
        }

        await persistOnce();
        closeQuietly(controller);
      } catch (err) {
        if (cancelled || signal.aborted) {
          closeQuietly(controller);
          return;
        }
        await persistOnce();
        controller.error(err);
      } finally {
        reader.releaseLock();
      }
    },
    cancel() {
      cancelled = true;
      reader.cancel().catch(() => {});
    },
  });
}
