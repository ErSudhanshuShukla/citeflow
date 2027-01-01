import mongoose from "mongoose";
import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/agent/tools/types";
import {
  TEXT_INDEX_NAME,
  VECTOR_INDEX_NAME,
  embedQuery,
} from "@/lib/ai/embeddings";
import {
  fuseAndRerank,
  type HybridCandidateRow,
  type RetrievedChunk,
} from "@/lib/ai/rag";
import { logger } from "@/lib/core/logger";
import { connectDB } from "@/lib/core/mongodb";
import KnowledgeChunk from "@/models/KnowledgeChunk";

const MIN_VECTOR_SCORE = 0.62;
const CANDIDATE_LIMIT = 12;
const HYBRID_TOP_K = 4;

interface RawChunkRow {
  docId: mongoose.Types.ObjectId;
  docTitle: string;
  chunkIndex: number;
  parentIndex?: number;
  text: string;
  parentText?: string;
  score: number;
}

function toCandidate(row: RawChunkRow): HybridCandidateRow {
  return {
    docId: row.docId.toString(),
    docTitle: row.docTitle,
    chunkIndex: row.chunkIndex,
    parentIndex: row.parentIndex ?? row.chunkIndex,
    text: row.text,
    parentText: row.parentText || row.text,
    score: row.score,
  };
}

/**
 * LangSmith-traced Hybrid RAG retriever:
 * - Semantic: Gemini 768-dim embedding + MongoDB Atlas `$vectorSearch`
 * - Keyword: MongoDB Atlas Search BM25 (`$search`)
 * - Fusion: Reciprocal Rank Fusion (RRF, k=60) deduplicated by parent section
 * - Reranking: Cross-score reranker (coverage + phrase + title boosts)
 */
export const runKnowledgeSearch = traceable(
  async (query: string, userId: string): Promise<RetrievedChunk[]> => {
    await connectDB();
    const userObjectId = new mongoose.Types.ObjectId(userId);

    const vectorPromise = (async (): Promise<RawChunkRow[]> => {
      try {
        const queryVector = await embedQuery(query);
        return await KnowledgeChunk.aggregate<RawChunkRow>([
          {
            $vectorSearch: {
              index: VECTOR_INDEX_NAME,
              path: "embedding",
              queryVector,
              numCandidates: 80,
              limit: CANDIDATE_LIMIT,
              filter: { userId: userObjectId },
            },
          },
          {
            $project: {
              docId: 1,
              docTitle: 1,
              chunkIndex: 1,
              parentIndex: 1,
              text: 1,
              parentText: 1,
              score: { $meta: "vectorSearchScore" },
            },
          },
        ]);
      } catch (err) {
        logger.warn(
          "Atlas vector search unavailable, falling back to BM25 results",
          { error: err }
        );
        return [];
      }
    })();

    const bm25Promise = KnowledgeChunk.aggregate<RawChunkRow>([
      {
        $search: {
          index: TEXT_INDEX_NAME,
          compound: {
            filter: [
              {
                equals: {
                  path: "userId",
                  value: userObjectId,
                },
              },
            ],
            must: [
              {
                text: {
                  query,
                  path: ["text", "docTitle"],
                },
              },
            ],
          },
        },
      },
      { $limit: CANDIDATE_LIMIT },
      {
        $project: {
          docId: 1,
          docTitle: 1,
          chunkIndex: 1,
          parentIndex: 1,
          text: 1,
          parentText: 1,
          score: { $meta: "searchScore" },
        },
      },
    ]).catch((err) => {
      logger.warn(
        "Atlas BM25 text index unavailable, continuing with vector results",
        { error: err }
      );
      return [] as RawChunkRow[];
    });

    const [vectorRaw, bm25Raw] = await Promise.all([vectorPromise, bm25Promise]);

    const vectorRows = vectorRaw
      .filter((r) => r.score >= MIN_VECTOR_SCORE)
      .map(toCandidate);
    const bm25Rows = bm25Raw.map(toCandidate);

    logger.debug("Knowledge hybrid search completed", {
      vectorRaw: vectorRaw.length,
      vectorKept: vectorRows.length,
      topVectorScore: vectorRaw[0]?.score ?? null,
      bm25Raw: bm25Raw.length,
    });

    return fuseAndRerank(query, vectorRows, bm25Rows, HYBRID_TOP_K);
  },
  { name: "tool:search_knowledge", run_type: "retriever" }
);

/**
 * Knowledge Search Tool — Parent-Child Hybrid RAG (`$vectorSearch` + BM25 `$search` + RRF + reranking)
 * over `knowledgechunks`, called by the LLM router only for document/note questions.
 */
export const knowledgeSearchTool: AgentTool = {
  name: "search_knowledge",
  label: "Searching Knowledge",
  description:
    "Searches the user's uploaded PDFs, saved notes, resume, syllabus, or knowledge base documents using Hybrid Vector + BM25 RAG. Always call when the user mentions their PDF/file/notes/resume/document (English or Hinglish, e.g. 'meri pdf', 'mere notes', 'uploaded doc').",
  parameters: {
    type: "OBJECT",
    properties: {
      query: {
        type: "STRING",
        description: "Focused search query for the document content.",
      },
    },
    required: ["query"],
  },
  execute: async (ctx: ToolContext): Promise<ToolResult | null> => {
    const q =
      typeof ctx.args?.query === "string" && ctx.args.query.trim()
        ? ctx.args.query.trim()
        : ctx.query;
    const chunks = await runKnowledgeSearch(q, ctx.userId);
    if (chunks.length === 0) {
      return null;
    }

    const uniqueDocs = new Set(chunks.map((c) => c.docTitle)).size;
    return {
      name: "search_knowledge",
      label: "Searched Knowledge",
      detail: `Found ${chunks.length} section${chunks.length === 1 ? "" : "s"} in ${uniqueDocs} source${uniqueDocs === 1 ? "" : "s"}`,
      contextBlock: "",
      chunks,
    };
  },
};
