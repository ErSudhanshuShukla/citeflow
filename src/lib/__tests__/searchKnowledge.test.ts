import mongoose from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/core/logger";

const embedQueryMock = vi.fn();
const aggregateMock = vi.fn();

vi.mock("@/lib/core/mongodb", () => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/ai/embeddings", () => ({
  VECTOR_INDEX_NAME: "knowledge_vector_index",
  TEXT_INDEX_NAME: "knowledge_text_index",
  embedQuery: (...args: unknown[]) => embedQueryMock(...args),
}));

vi.mock("@/models/KnowledgeChunk", () => ({
  default: {
    aggregate: (...args: unknown[]) => aggregateMock(...args),
  },
}));

import { runKnowledgeSearch } from "@/agent/tools/searchKnowledge";

describe("runKnowledgeSearch BM25 fallback", () => {
  const userId = new mongoose.Types.ObjectId().toString();
  const docId = new mongoose.Types.ObjectId();

  const bm25Row = {
    docId,
    docTitle: "NCEC Overview",
    chunkIndex: 0,
    parentIndex: 0,
    text: "NCEC was founded in 2018.",
    parentText: "NCEC was founded in 2018 in Noida.",
    score: 4.2,
  };

  beforeEach(() => {
    embedQueryMock.mockReset();
    aggregateMock.mockReset();
  });

  it("logs a warning and returns BM25 results when embedQuery fails", async () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => logger);
    embedQueryMock.mockRejectedValue(new Error("Gemini 429"));
    aggregateMock.mockResolvedValue([bm25Row]);

    const results = await runKnowledgeSearch("NCEC founded", userId);
    expect(results).toHaveLength(1);
    expect(results[0].docTitle).toBe("NCEC Overview");
    expect(results[0].text).toContain("NCEC was founded in 2018");
    expect(warnSpy).toHaveBeenCalledWith(
      "Atlas vector search unavailable, falling back to BM25 results",
      expect.objectContaining({ error: expect.any(Error) })
    );
    warnSpy.mockRestore();
  });

  it("logs a warning and returns BM25 results when $vectorSearch fails", async () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => logger);
    embedQueryMock.mockResolvedValue([0.1, 0.2, 0.3]);
    aggregateMock.mockImplementation((pipeline: Array<Record<string, unknown>>) => {
      if ("$vectorSearch" in pipeline[0]) {
        return Promise.reject(new Error("Atlas vector index offline"));
      }
      return Promise.resolve([bm25Row]);
    });

    const results = await runKnowledgeSearch("NCEC founded", userId);
    expect(results).toHaveLength(1);
    expect(results[0].docTitle).toBe("NCEC Overview");
    expect(warnSpy).toHaveBeenCalledWith(
      "Atlas vector search unavailable, falling back to BM25 results",
      expect.objectContaining({ error: expect.any(Error) })
    );
    warnSpy.mockRestore();
  });
});
