import mongoose from "mongoose";
import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import { VECTOR_INDEX_NAME, embedQuery } from "@/lib/embeddings";
import { connectDB } from "@/lib/mongodb";
import type { RetrievedChunk } from "@/lib/rag";
import KnowledgeChunk from "@/models/KnowledgeChunk";

// Trigger Atlas Vector Search ONLY when the user explicitly references their saved files/notes
const KNOWLEDGE_QUERY_PATTERN =
  /\b(notes?|pdfs?|documents?|docs?|uploaded|knowledge|files?|sources?|resume|cv|syllabus|report|according to|from my|in my|mere notes)\b/i;

const MIN_VECTOR_SCORE = 0.72;
const VECTOR_TOP_K = 4;

interface VectorChunkRow {
  docTitle: string;
  chunkIndex: number;
  text: string;
  score: number;
}

export function isExplicitKnowledgeQuery(query: string): boolean {
  return KNOWLEDGE_QUERY_PATTERN.test(query);
}

/**
 * LangSmith-traced semantic retriever powered strictly by Gemini embeddings +
 * MongoDB Atlas Vector Search (`$vectorSearch`, no BM25/TF-IDF fallback).
 */
export const runKnowledgeSearch = traceable(
  async (query: string, userId: string): Promise<RetrievedChunk[]> => {
    await connectDB();
    const queryVector = await embedQuery(query);

    const rows = await KnowledgeChunk.aggregate<VectorChunkRow>([
      {
        $vectorSearch: {
          index: VECTOR_INDEX_NAME,
          path: "embedding",
          queryVector,
          numCandidates: 60,
          limit: VECTOR_TOP_K,
          filter: { userId: new mongoose.Types.ObjectId(userId) },
        },
      },
      {
        $project: {
          docTitle: 1,
          chunkIndex: 1,
          text: 1,
          score: { $meta: "vectorSearchScore" },
        },
      },
    ]);

    return rows
      .filter((row) => row.score >= MIN_VECTOR_SCORE)
      .map((row, idx) => ({
        sourceNumber: idx + 1,
        docTitle: row.docTitle,
        chunkIndex: row.chunkIndex,
        text: row.text,
        score: row.score,
      }));
  },
  { name: "tool:search_knowledge", run_type: "retriever" }
);

/**
 * Knowledge Search Tool — retrieves citation-backed semantic passages from
 * MongoDB Atlas Vector Search (`knowledgechunks`) ONLY when explicitly requested.
 * Skipped in Temporary Chat mode and for general/casual prompts.
 */
export const knowledgeSearchTool: AgentTool = {
  name: "search_knowledge",
  label: "Searching Knowledge",
  description:
    "Semantic vector search over user notes and PDFs via MongoDB Atlas Vector Search.",
  shouldRun: (ctx) => !ctx.temporary && isExplicitKnowledgeQuery(ctx.query),
  execute: async (ctx: ToolContext): Promise<ToolResult | null> => {
    const chunks = await runKnowledgeSearch(ctx.query, ctx.userId);
    if (chunks.length === 0) {
      return null;
    }

    const uniqueDocs = new Set(chunks.map((c) => c.docTitle)).size;
    return {
      name: "search_knowledge",
      label: "Searched Knowledge",
      detail: `Found ${chunks.length} passage${chunks.length === 1 ? "" : "s"} in ${uniqueDocs} source${uniqueDocs === 1 ? "" : "s"}`,
      contextBlock: "",
      chunks,
    };
  },
};
