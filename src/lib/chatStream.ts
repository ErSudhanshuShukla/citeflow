import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { logger } from "@/lib/logger";
import Chat from "@/models/Chat";
import type { ChatMessage } from "@/types/chat";

// Short sidebar title derived from the first user prompt
export function createChatTitle(firstPrompt: string): string {
  const clean = firstPrompt.replace(/\s+/g, " ").trim();
  if (!clean) return "New chat";
  return clean.length > 56 ? `${clean.slice(0, 56).trim()}...` : clean;
}

// Find an existing chat owned by the user or auto-create a new one before streaming
export async function resolveOrCreateChat({
  chatId,
  userId,
  model,
  latestMessage,
}: {
  chatId?: string | null;
  userId: string;
  model: string;
  latestMessage: ChatMessage;
}): Promise<string | null> {
  try {
    await connectDB();

    if (chatId && mongoose.isValidObjectId(chatId)) {
      const existing = await Chat.findOne({ _id: chatId, userId }).select(
        "_id title"
      );

      if (existing) {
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
        return existing._id.toString();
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
    return created._id.toString();
  } catch (err) {
    // Log DB issues without blocking the live AI response
    logger.error("Chat persistence error", { error: err, userId, chatId });
    return null;
  }
}

export async function saveAssistantReply(
  chatId: string,
  userId: string,
  content: string
) {
  const trimmed = content.trim();
  if (!trimmed) return;

  try {
    await connectDB();
    await Chat.updateOne(
      { _id: chatId, userId },
      { $push: { messages: { role: "assistant", content: trimmed } } }
    );
  } catch (err) {
    logger.error("Failed to save assistant reply", { error: err, userId, chatId });
  }
}

// Converts an OpenAI-compatible SSE stream into plain-text deltas and saves on finish/abort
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

  return new ReadableStream({
    async start(controller) {
      let buffer = "";
      let accumulated = "";
      let saved = false;

      const persistOnce = async () => {
        if (saved) return;
        saved = true;
        await onComplete(accumulated);
      };

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || !line.startsWith("data:")) continue;

            const payload = line.slice(5).trim();
            if (payload === "[DONE]") {
              await persistOnce();
              controller.close();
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
        controller.close();
      } catch (err) {
        await persistOnce();
        if (signal.aborted) controller.close();
        else controller.error(err);
      } finally {
        reader.releaseLock();
      }
    },
    cancel() {
      reader.cancel().catch(() => {});
    },
  });
}
