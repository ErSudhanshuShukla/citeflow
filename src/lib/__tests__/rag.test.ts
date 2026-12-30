import { describe, expect, it } from "vitest";
import {
  applySlidingWindow,
  buildRagSystemContext,
  chunkText,
  retrieveTopChunks,
} from "@/lib/rag";

describe("rag helpers", () => {
  it("keeps only the latest N messages in sliding window", () => {
    const msgs = Array.from({ length: 20 }, (_, i) => ({
      role: "user" as const,
      content: `msg-${i}`,
    }));
    const trimmed = applySlidingWindow(msgs, 5);
    expect(trimmed).toHaveLength(5);
    expect(trimmed[0].content).toBe("msg-15");
    expect(trimmed[4].content).toBe("msg-19");
  });

  it("splits paragraphs cleanly without losing content", () => {
    const text = [
      "First paragraph explains authentication using Google OAuth and JWT sessions.",
      "Second paragraph describes MongoDB indexing for fast sidebar chat queries.",
      "Third paragraph covers Upstash Redis sliding-window rate limiting on the API.",
    ].join("\n\n");

    const chunks = chunkText(text, 120, 20);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.some((c) => c.text.includes("Google OAuth"))).toBe(true);
    expect(chunks.some((c) => c.text.includes("Upstash Redis"))).toBe(true);
  });

  it("uses hybrid search + reranking to rank exact phrase & rare codes first", () => {
    const docs = [
      {
        id: "1",
        title: "Database Troubleshooting",
        chunks: [
          {
            index: 0,
            text: "When MongoDB throws E11000 duplicate key error, check your partial unique index on shareId.",
          },
          {
            index: 1,
            text: "Always keep connection pooling cached across serverless invocations.",
          },
        ],
      },
      {
        id: "2",
        title: "Cooking Tips",
        chunks: [
          { index: 0, text: "Boil pasta in salted water for ten minutes." },
        ],
      },
    ];

    const hits = retrieveTopChunks("E11000 duplicate key error", docs);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].docTitle).toBe("Database Troubleshooting");
    expect(hits[0].chunkIndex).toBe(0);
    expect(hits[0].sourceNumber).toBe(1);

    const ctx = buildRagSystemContext(hits);
    expect(ctx).toContain("[1] (Database Troubleshooting)");
  });
});
