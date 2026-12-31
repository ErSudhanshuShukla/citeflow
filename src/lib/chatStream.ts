import mongoose from "mongoose";
import { embedDocuments } from "@/lib/embeddings";
import { connectDB } from "@/lib/mongodb";
import { logger } from "@/lib/logger";
import Chat from "@/models/Chat";
import ChatChunk from "@/models/ChatChunk";
import type { ChatMessage } from "@/types/chat";

// Short sidebar title derived from the first user prompt
export function createChatTitle(firstPrompt: string): string {
  const clean = firstPrompt.replace(/\s+/g, " ").trim();
  if (!clean) return "New chat";
  return clean.length > 56 ? `${clean.slice(0, 56).trim()}...` : clean;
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
          const $set: { model: string; messages: ChatMessage[]; title?: string } =
            { model, messages: nextMessages };
          if (
            (replaceFromIndex === 0 || existing.title === "New chat") &&
            latestMessage.role === "user"
          ) {
            $set.title = createChatTitle(latestMessage.content);
          }
          await Chat.updateOne({ _id: existing._id, userId }, { $set });
          await ChatChunk.deleteMany({ chatId: existing._id, userId }).catch(
            () => {}
          );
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

export async function saveAssistantReply(
  chatId: string,
  userId: string,
  content: string,
  userPrompt?: string
) {
  const trimmed = content.trim();
  if (!trimmed) return;

  try {
    await connectDB();
    const updated = await Chat.findOneAndUpdate(
      { _id: chatId, userId },
      { $push: { messages: { role: "assistant", content: trimmed } } },
      { new: true }
    )
      .select("title")
      .lean();

    // Embed the completed turn into `chatchunks` for cross-chat Atlas Vector Search
    const entries: { role: "user" | "assistant"; text: string }[] = [];
    if (userPrompt?.trim()) {
      entries.push({ role: "user", text: userPrompt.trim().slice(0, 1200) });
    }
    entries.push({ role: "assistant", text: trimmed.slice(0, 1200) });

    void embedDocuments(entries.map((e) => e.text))
      .then((vectors) =>
        ChatChunk.insertMany(
          entries.map((entry, idx) => ({
            userId,
            chatId,
            chatTitle: updated?.title || "Chat",
            role: entry.role,
            text: entry.text,
            embedding: vectors[idx],
          }))
        )
      )
      .catch((embedErr) => {
        logger.warn("Skipped chat turn vector indexing", {
          error: embedErr,
          userId,
          chatId,
        });
      });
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
