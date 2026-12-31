import mongoose from "mongoose";
import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import { CHAT_VECTOR_INDEX_NAME, embedQuery } from "@/lib/embeddings";
import { connectDB } from "@/lib/mongodb";
import ChatChunk from "@/models/ChatChunk";

const PAST_CHAT_QUERY_PATTERN =
  /\b(previous chat|earlier chat|last chat|before|we talked|we discussed|i asked|i told you|remember when|past conversation|pichhli chat|pehle bataya|pehle pucha|yaad hai)\b/i;

const MIN_CHAT_VECTOR_SCORE = 0.72;

interface ChatVectorRow {
  chatId: mongoose.Types.ObjectId;
  chatTitle: string;
  role: "user" | "assistant";
  text: string;
  score: number;
}

/**
 * LangSmith-traced semantic search over past MongoDB chat turns using
 * Gemini embeddings + Atlas Vector Search (`chat_vector_index`).
 * Excludes the currently open chat so results only bring in cross-chat memory.
 */
const runPastChatSearch = traceable(
  async (
    query: string,
    userId: string,
    excludeChatId?: string | null
  ): Promise<ChatVectorRow[]> => {
    await connectDB();
    const queryVector = await embedQuery(query);

    const rows = await ChatChunk.aggregate<ChatVectorRow>([
      {
        $vectorSearch: {
          index: CHAT_VECTOR_INDEX_NAME,
          path: "embedding",
          queryVector,
          numCandidates: 60,
          limit: 8,
          filter: { userId: new mongoose.Types.ObjectId(userId) },
        },
      },
      {
        $project: {
          chatId: 1,
          chatTitle: 1,
          role: 1,
          text: 1,
          score: { $meta: "vectorSearchScore" },
        },
      },
    ]);

    return rows
      .filter(
        (row) =>
          row.score >= MIN_CHAT_VECTOR_SCORE &&
          (!excludeChatId || row.chatId.toString() !== excludeChatId)
      )
      .slice(0, 3);
  },
  { name: "tool:search_past_chats", run_type: "retriever" }
);

/**
 * Past Chats Memory Tool — retrieves semantically relevant snippets from previous
 * saved chats via MongoDB Atlas Vector Search (skipped in Temporary Chat mode).
 */
export const searchPastChatsTool: AgentTool = {
  name: "search_past_chats",
  label: "Searching past chats",
  description:
    "Semantic vector search across the user's previous saved conversations.",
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
      .map(
        (h) =>
          `[Chat: ${h.chatTitle}]\n${h.role === "user" ? "User" : "Assistant"}: ${h.text}`
      )
      .join("\n\n");

    return {
      name: "search_past_chats",
      label: "Searched past chats",
      detail: `Found ${hits.length} snippet${hits.length === 1 ? "" : "s"}`,
      contextBlock: `Relevant excerpts from the user's previous conversations:\n${formatted}\nReference these naturally if they answer the question.`,
    };
  },
};
