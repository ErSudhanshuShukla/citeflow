/**
 * Google Gemini Embeddings helper (REST API — zero extra SDK dependencies).
 * Uses `gemini-embedding-001` with 768-dim Matryoshka vectors for MongoDB Atlas Vector Search.
 */
import { ExternalServiceError } from "@/lib/core/errors";
import { getServerEnv } from "@/lib/core/env";

export const EMBEDDING_DIMENSIONS = 768;
export const VECTOR_INDEX_NAME = "knowledge_vector_index";
export const TEXT_INDEX_NAME = "knowledge_text_index";
const GEMINI_BATCH_LIMIT = 50;

export type EmbeddingTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

function normalizeModelName(model: string): string {
  return model.startsWith("models/") ? model : `models/${model}`;
}

/**
 * Embeds a single query string for similarity lookup against stored document vectors.
 */
export async function embedQuery(text: string): Promise<number[]> {
  const { GEMINI_API_KEY, GEMINI_EMBEDDING_MODEL } = getServerEnv();
  const model = normalizeModelName(GEMINI_EMBEDDING_MODEL);
  const url = `https://generativelanguage.googleapis.com/v1beta/${model}:embedContent`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": GEMINI_API_KEY,
    },
    body: JSON.stringify({
      model,
      content: { parts: [{ text }] },
      taskType: "RETRIEVAL_QUERY",
      outputDimensionality: EMBEDDING_DIMENSIONS,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ExternalServiceError(
      `Gemini embedding error (${res.status}): ${body || res.statusText}`,
      res.status
    );
  }

  const data = (await res.json()) as { embedding?: { values?: number[] } };
  const values = data.embedding?.values;
  if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS) {
    throw new ExternalServiceError("Invalid query embedding returned by Gemini.");
  }
  return values;
}

/**
 * Embeds document chunks in batches of 50 for fast PDF/note ingestion.
 */
export async function embedDocuments(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const { GEMINI_API_KEY, GEMINI_EMBEDDING_MODEL } = getServerEnv();
  const model = normalizeModelName(GEMINI_EMBEDDING_MODEL);
  const url = `https://generativelanguage.googleapis.com/v1beta/${model}:batchEmbedContents`;

  const vectors: number[][] = [];

  for (let i = 0; i < texts.length; i += GEMINI_BATCH_LIMIT) {
    const slice = texts.slice(i, i + GEMINI_BATCH_LIMIT);
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": GEMINI_API_KEY,
      },
      body: JSON.stringify({
        requests: slice.map((text) => ({
          model,
          content: { parts: [{ text }] },
          taskType: "RETRIEVAL_DOCUMENT",
          outputDimensionality: EMBEDDING_DIMENSIONS,
        })),
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new ExternalServiceError(
        `Gemini batch embedding error (${res.status}): ${body || res.statusText}`,
        res.status
      );
    }

    const data = (await res.json()) as {
      embeddings?: Array<{ values?: number[] }>;
    };
    const batch = data.embeddings ?? [];
    if (batch.length !== slice.length) {
      throw new ExternalServiceError(
        "Gemini batch embedding count mismatch."
      );
    }

    for (const item of batch) {
      if (!Array.isArray(item.values) || item.values.length !== EMBEDDING_DIMENSIONS) {
        throw new ExternalServiceError(
          "Invalid document embedding returned by Gemini."
        );
      }
      vectors.push(item.values);
    }
  }

  return vectors;
}
