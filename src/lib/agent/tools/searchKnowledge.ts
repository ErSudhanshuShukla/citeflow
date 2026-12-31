import { traceable } from "langsmith/traceable";
import {
  extractMathExpression,
  safeCalculate,
} from "@/lib/agent/helpers/calculator";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import { connectDB } from "@/lib/mongodb";
import { retrieveTopChunks, type RetrievedChunk } from "@/lib/rag";
import KnowledgeDoc from "@/models/Document";

const KNOWLEDGE_QUERY_PATTERN =
  /\b(notes?|pdf|document|doc|uploaded|knowledge|file|source|resume|syllabus|according to|from my|mere notes|summarize|explain)\b/i;

export function isExplicitKnowledgeQuery(query: string): boolean {
  return KNOWLEDGE_QUERY_PATTERN.test(query);
}

/**
 * LangSmith-traced Hybrid RAG retriever over the signed-in user's MongoDB KnowledgeDocs.
 * Uses BM25 + TF-IDF Cosine similarity fused with RRF and lightweight reranking.
 */
export const runKnowledgeSearch = traceable(
  async (query: string, userId: string): Promise<RetrievedChunk[]> => {
    await connectDB();
    const docs = await KnowledgeDoc.find({ userId })
      .select("_id title chunks")
      .limit(30)
      .lean();

    if (docs.length === 0) return [];

    return retrieveTopChunks(
      query,
      docs.map((d) => ({
        id: d._id.toString(),
        title: d.title,
        chunks: d.chunks,
      }))
    );
  },
  { name: "tool:search_knowledge", run_type: "retriever" }
);

/**
 * Knowledge Search Tool — retrieves citation-backed passages from user PDFs and notes.
 * Skipped automatically in Temporary Chat mode so no personal docs are queried.
 */
export const knowledgeSearchTool: AgentTool = {
  name: "search_knowledge",
  label: "Searching Knowledge",
  description: "Hybrid BM25 + Cosine RAG search over user notes and PDFs.",
  shouldRun: (ctx) => {
    if (ctx.temporary) return false;
    const trimmed = ctx.query.trim();
    if (trimmed.length <= 2) return false;
    // Skip RAG on pure arithmetic or calculator queries unless user explicitly references docs/notes
    if (!/[a-zA-Z]{2,}/.test(trimmed)) return false;
    const expr = extractMathExpression(trimmed);
    if (expr && safeCalculate(expr) !== null && !isExplicitKnowledgeQuery(trimmed)) {
      return false;
    }
    return true;
  },
  execute: async (ctx: ToolContext): Promise<ToolResult | null> => {
    const chunks = await runKnowledgeSearch(ctx.query, ctx.userId);
    if (chunks.length === 0) {
      // Skip noise in AgentSteps when no docs match a casual query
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
