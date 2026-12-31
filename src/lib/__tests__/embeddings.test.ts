import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EMBEDDING_DIMENSIONS,
  embedDocuments,
  embedQuery,
} from "@/lib/ai/embeddings";
import { ExternalServiceError } from "@/lib/core/errors";

const ORIGINAL_ENV = { ...process.env };

function mockVector(seed = 0.1): number[] {
  return Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => seed + i * 0.0001);
}

describe("Gemini embeddings", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.FREEAI_API_KEY = "test-freeai";
    process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/citeflow";
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = { ...ORIGINAL_ENV };
  });

  it("embeds a single query with 768 dims using x-goog-api-key header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ embedding: { values: mockVector() } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const vec = await embedQuery("MongoDB vector search");
    expect(vec).toHaveLength(EMBEDDING_DIMENSIONS);

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("gemini-embedding-001:embedContent");
    expect((init as RequestInit).headers).toMatchObject({
      "x-goog-api-key": "test-gemini-key",
    });
    const body = JSON.parse(String((init as RequestInit).body));
    expect(body.taskType).toBe("RETRIEVAL_QUERY");
    expect(body.outputDimensionality).toBe(768);
  });

  it("batches document chunk embeddings cleanly", async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      const parsed = JSON.parse(String((init as RequestInit).body)) as {
        requests: Array<unknown>;
      };
      return new Response(
        JSON.stringify({
          embeddings: parsed.requests.map((_, idx) => ({
            values: mockVector(idx * 0.01),
          })),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const chunks = Array.from({ length: 55 }, (_, i) => `chunk ${i}`);
    const vectors = await embedDocuments(chunks);
    expect(vectors).toHaveLength(55);
    expect(vectors[0]).toHaveLength(EMBEDDING_DIMENSIONS);
    // Split into batches of 50 + 5
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws ExternalServiceError on upstream failure (no fallback)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("quota exceeded", { status: 429 }))
    );

    await expect(embedQuery("test")).rejects.toThrow(ExternalServiceError);
  });
});
