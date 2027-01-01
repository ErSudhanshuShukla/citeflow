import { describe, expect, it } from "vitest";
import { rankPastChatsByQuery } from "@/agent/tools/searchPastChats";

describe("rankPastChatsByQuery", () => {
  const chats = Array.from({ length: 18 }, (_, i) => ({
    title: `Unrelated chat ${i}`,
    summary: `General notes about topic ${i}.`,
  }));
  // Place target chats beyond the latest 15
  chats.push({
    title: "MongoDB indexing tips",
    summary: "Discussed compound indexes and query plans.",
  });
  chats.push({
    title: "Deployment checklist",
    summary: "Configured Vercel env vars and MongoDB Atlas vector search.",
  });

  it("finds and ranks older chats matching title and summary beyond the latest 15", () => {
    const results = rankPastChatsByQuery(
      chats,
      "what did we discuss about MongoDB Atlas",
      5
    );

    expect(results[0].title).toBe("MongoDB indexing tips");
    expect(results[1].title).toBe("Deployment checklist");
  });

  it("falls back to most recent chats when query has no keyword match", () => {
    const results = rankPastChatsByQuery(chats, "zzzznonexistent", 3);
    expect(results.map((c) => c.title)).toEqual([
      "Unrelated chat 0",
      "Unrelated chat 1",
      "Unrelated chat 2",
    ]);
  });
});
