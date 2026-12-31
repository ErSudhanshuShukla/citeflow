import mongoose from "mongoose";
import { traceable } from "langsmith/traceable";
import {
  extractMathExpression,
  safeCalculate,
} from "@/lib/agent/helpers/calculator";
import {
  extractPublicUrl,
  extractTextForStats,
  tryConvertUnit,
  tryRunDevUtility,
} from "@/lib/agent/helpers/utility";
import {
  extractDictionaryWord,
  extractGitHubRepo,
  extractNewsQuery,
  extractTimezone,
  extractWeatherLocation,
  extractWebSearchQuery,
} from "@/lib/agent/helpers/web";
import { DATE_TIME_PATTERN } from "@/lib/agent/tools/currentDateTime";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import { VECTOR_INDEX_NAME, embedQuery } from "@/lib/embeddings";
import { connectDB } from "@/lib/mongodb";
import type { RetrievedChunk } from "@/lib/rag";
import KnowledgeChunk from "@/models/KnowledgeChunk";

const KNOWLEDGE_QUERY_PATTERN =
  /\b(notes?|pdf|document|doc|uploaded|knowledge|file|source|resume|syllabus|according to|from my|mere notes|summarize|explain)\b/i;

const SMALL_TALK_PATTERN =
  /^(hi+|he+y+|hello+|yo|hola|namaste|sup|what'?s up|how are you|good (?:morning|afternoon|evening|night)|thanks?|thank you|thx|ty|ok+|okay|cool|nice|great|awesome|got it|sure|yes|yeah|yep|no|nope|bye+|goodbye|see ya|hmm+|k)[!.,?\s]*$/i;

const MIN_VECTOR_SCORE = 0.72;
const VECTOR_TOP_K = 4;

// Skips Atlas Vector Search + Gemini embedding calls on dedicated utility/live queries
function isDedicatedToolQuery(query: string): boolean {
  const expr = extractMathExpression(query);
  if (expr && safeCalculate(expr) !== null) return true;
  if (tryConvertUnit(query) !== null) return true;
  if (extractTextForStats(query) !== null) return true;
  if (tryRunDevUtility(query) !== null) return true;
  if (extractTimezone(query) !== null) return true;
  if (DATE_TIME_PATTERN.test(query)) return true;
  if (extractDictionaryWord(query) !== null) return true;
  if (extractGitHubRepo(query) !== null) return true;
  if (extractWeatherLocation(query) !== null) return true;
  if (extractNewsQuery(query) !== null) return true;
  if (extractWebSearchQuery(query) !== null) return true;
  if (extractPublicUrl(query) !== null) return true;
  return false;
}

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
 * MongoDB Atlas Vector Search (`knowledgechunks`). Skipped in Temporary Chat mode.
 */
export const knowledgeSearchTool: AgentTool = {
  name: "search_knowledge",
  label: "Searching Knowledge",
  description:
    "Semantic vector search over user notes and PDFs via MongoDB Atlas Vector Search.",
  shouldRun: (ctx) => {
    if (ctx.temporary) return false;
    const trimmed = ctx.query.trim();
    if (trimmed.length <= 2) return false;
    if (!/[a-zA-Z]{2,}/.test(trimmed)) return false;

    const explicit = isExplicitKnowledgeQuery(trimmed);
    if (!explicit) {
      if (SMALL_TALK_PATTERN.test(trimmed)) return false;
      if (isDedicatedToolQuery(trimmed)) return false;
      // Skip vague single short words like "test" or "help"
      const wordCount = trimmed.split(/\s+/).length;
      if (wordCount < 2 && trimmed.length < 12) return false;
    }
    return true;
  },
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
