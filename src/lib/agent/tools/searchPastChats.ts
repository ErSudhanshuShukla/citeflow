import mongoose from "mongoose";
import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import { connectDB } from "@/lib/mongodb";
import Chat from "@/models/Chat";

const PAST_CHAT_QUERY_PATTERN =
  /\b(previous chat|earlier chat|last chat|before|we talked|we discussed|i asked|i told you|remember when|past conversation|pichhli chat|pehle bataya|pehle pucha|yaad hai)\b/i;

interface ChatSummaryRow {
  title: string;
  summary: string;
}

/**
 * LangSmith-traced lookup over concise AI-generated `Chat.summary` fields.
 * Uses the existing `{ userId: 1, updatedAt: -1 }` index — zero extra vector index needed.
 */
const runPastChatSearch = traceable(
  async (
    userId: string,
    excludeChatId?: string | null
  ): Promise<ChatSummaryRow[]> => {
    await connectDB();

    const filter = {
      userId,
      summary: { $exists: true, $ne: "" },
      ...(excludeChatId && mongoose.isValidObjectId(excludeChatId)
        ? { _id: { $ne: excludeChatId } }
        : {}),
    };

    const chats = await Chat.find(filter)
      .select("title summary")
      .sort({ updatedAt: -1 })
      .limit(15)
      .lean();

    return chats
      .filter((c) => Boolean(c.summary?.trim()))
      .map((c) => ({ title: c.title, summary: c.summary!.trim() }));
  },
  { name: "tool:search_past_chats", run_type: "retriever" }
);

/**
 * Past Chats Memory Tool — injects concise AI-generated summaries from previous
 * saved chats (skipped in Temporary Chat mode).
 */
export const searchPastChatsTool: AgentTool = {
  name: "search_past_chats",
  label: "Searching past chats",
  description:
    "Recalls concise AI-generated summaries from the user's previous saved conversations.",
  shouldRun: (ctx) =>
    !ctx.temporary && PAST_CHAT_QUERY_PATTERN.test(ctx.query),
  execute: async (ctx: ToolContext): Promise<ToolResult | null> => {
    const hits = await runPastChatSearch(ctx.userId, ctx.activeChatId);
    if (hits.length === 0) {
      return {
        name: "search_past_chats",
        label: "Searched past chats",
        detail: "No past chat summaries yet",
        contextBlock: "",
      };
    }

    const formatted = hits
      .map((h) => `[Chat: ${h.title}]\n${h.summary}`)
      .join("\n\n");

    return {
      name: "search_past_chats",
      label: "Searched past chats",
      detail: `Checked ${hits.length} chat summar${hits.length === 1 ? "y" : "ies"}`,
      contextBlock: `Summaries of the user's previous conversations:\n${formatted}\nReference these naturally if they answer the question.`,
    };
  },
};
