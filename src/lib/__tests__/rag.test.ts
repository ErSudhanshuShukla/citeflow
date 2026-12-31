import { describe, expect, it } from "vitest";
import {
  applySlidingWindow,
  buildRagSystemContext,
  chunkParentChild,
  chunkText,
  fuseAndRerank,
  retrieveTopChunks,
} from "@/lib/ai/rag";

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

  it("splits markdown into structure-aware parent-child chunks", () => {
    const md = [
      "# Architecture",
      "CiteFlow uses MongoDB Atlas Vector Search with 768-dim Gemini embeddings for semantic recall. It also uses BM25 text search fused with Reciprocal Rank Fusion.",
      "",
      "## Deployment",
      "Deploy CiteFlow on Vercel with environment variables configured securely in project settings.",
    ].join("\n");

    const chunks = chunkParentChild(md, 400, 90, 15);
    expect(chunks.length).toBeGreaterThanOrEqual(2);

    const archChunks = chunks.filter((c) => c.parentIndex === 0);
    expect(archChunks.length).toBeGreaterThanOrEqual(2);
    // Every child chunk points to the larger parent section for rich context
    expect(archChunks[0].parentText).toContain("# Architecture");
    expect(archChunks[0].parentText.length).toBeGreaterThan(
      archChunks[0].text.length
    );

    const deployChunk = chunks.find((c) =>
      c.parentText.includes("## Deployment")
    );
    expect(deployChunk).toBeDefined();
  });

  it("fuses vector + BM25 rows via RRF, deduplicates parents, and reranks", () => {
    const vectorRows = [
      {
        docId: "d1",
        docTitle: "RAG Guide",
        chunkIndex: 0,
        parentIndex: 0,
        text: "child A",
        parentText: "Parent section about Reciprocal Rank Fusion and hybrid search.",
        score: 0.91,
      },
      {
        docId: "d1",
        docTitle: "RAG Guide",
        chunkIndex: 1,
        parentIndex: 0,
        text: "child B same parent",
        parentText: "Parent section about Reciprocal Rank Fusion and hybrid search.",
        score: 0.85,
      },
      {
        docId: "d2",
        docTitle: "Notes",
        chunkIndex: 0,
        parentIndex: 1,
        text: "other child",
        parentText: "Unrelated weather notes.",
        score: 0.78,
      },
    ];

    const bm25Rows = [
      {
        docId: "d1",
        docTitle: "RAG Guide",
        chunkIndex: 0,
        parentIndex: 0,
        text: "child A",
        parentText: "Parent section about Reciprocal Rank Fusion and hybrid search.",
        score: 4.2,
      },
    ];

    const results = fuseAndRerank("Reciprocal Rank Fusion", vectorRows, bm25Rows, 4);
    // Duplicate parentIndex=0 rows must collapse into one section
    expect(results).toHaveLength(2);
    expect(results[0].docTitle).toBe("RAG Guide");
    expect(results[0].sourceNumber).toBe(1);
    expect(results[0].text).toContain("Parent section about Reciprocal Rank Fusion");
  });
});
