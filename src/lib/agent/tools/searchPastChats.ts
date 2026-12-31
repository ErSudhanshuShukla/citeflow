import mongoose from "mongoose";
import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import { connectDB } from "@/lib/mongodb";
import { retrieveTopChunks, type RetrievedChunk } from "@/lib/rag";
import Chat from "@/models/Chat";

const PAST_CHAT_QUERY_PATTERN =
  /\b(previous chat|earlier chat|last chat|before|we talked|we discussed|i asked|i told you|remember when|past conversation|pichhli chat|pehle bataya|pehle pucha|yaad hai)\b/i;

/**
 * LangSmith-traced Hybrid RAG search over the signed-in user's past MongoDB chats.
 * Excludes the currently open chat so results only bring in cross-chat memory.
 */
const runPastChatSearch = traceable(
  async (
    query: string,
    userId: string,
    excludeChatId?: string | null
  ): Promise<RetrievedChunk[]> => {
    await connectDB();

    const filter =
      excludeChatId && mongoose.isValidObjectId(excludeChatId)
        ? { userId, _id: { $ne: excludeChatId } }
        : { userId };

    const chats = await Chat.find(filter, {
      title: 1,
      messages: { $slice: -20 },
    })
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean();

    if (chats.length === 0) return [];

    // Convert each recent chat's user/assistant messages into searchable chunks
    const docs = chats
      .map((chat) => ({
        id: chat._id.toString(),
        title: chat.title,
        chunks: chat.messages
          .filter((m) => m.role === "user" || m.role === "assistant")
          .slice(-20)
          .map((m, idx) => ({
            index: idx,
            text: `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 500)}`,
          })),
      }))
      .filter((d) => d.chunks.length > 0);

    return retrieveTopChunks(query, docs, 3);
  },
  { name: "tool:search_past_chats", run_type: "retriever" }
);

/**
 * Past Chats Memory Tool — retrieves relevant snippets from previous saved chats
 * when the user asks about earlier conversations (skipped in Temporary Chat mode).
 */
export const searchPastChatsTool: AgentTool = {
  name: "search_past_chats",
  label: "Searching past chats",
  description:
    "Searches the user's previous saved conversations for relevant context.",
  shouldRun: (ctx) =>
    !ctx.temporary && PAST_CHAT_QUERY_PATTERN.test(ctx.query),
  execute: async (ctx: ToolContext): Promise<ToolResult | null> => {
    const hits = await runPastChatSearch(
      ctx.query,
      ctx.userId,
      ctx.activeChatId
    );
    if (hits.length === 0) {
      return {
        name: "search_past_chats",
        label: "Searched past chats",
        detail: "No matching past chats",
        contextBlock: "",
      };
    }

    const formatted = hits
      .map((h) => `[Chat: ${h.docTitle}]\n${h.text}`)
      .join("\n\n");

    return {
      name: "search_past_chats",
      label: "Searched past chats",
      detail: `Found ${hits.length} snippet${hits.length === 1 ? "" : "s"}`,
      contextBlock: `Relevant excerpts from the user's previous conversations:\n${formatted}\nReference these naturally if they answer the question.`,
    };
  },
};
