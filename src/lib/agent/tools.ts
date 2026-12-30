import { traceable } from "langsmith/traceable";
import {
  extractMathExpression,
  safeCalculate,
} from "@/lib/agent/calculator";
import { connectDB } from "@/lib/mongodb";
import { retrieveTopChunks, type RetrievedChunk } from "@/lib/rag";
import KnowledgeDoc from "@/models/Document";

export interface ToolContext {
  query: string;
  userId: string;
  temporary: boolean;
}

export interface ToolResult {
  name: string;
  label: string;
  detail: string;
  contextBlock: string;
  chunks?: RetrievedChunk[];
}

export interface AgentTool {
  name: string;
  label: string;
  description: string;
  shouldRun: (ctx: ToolContext) => boolean;
  execute: (ctx: ToolContext) => Promise<ToolResult | null>;
}

const DATE_TIME_PATTERN =
  /\b(today('?s)? date|current (date|time)|what (time|day) is it|date today|day today|time now|aaj ki date|kya time)\b/i;

const KNOWLEDGE_QUERY_PATTERN =
  /\b(notes?|pdf|document|doc|uploaded|knowledge|file|source|resume|syllabus|according to|from my|mere notes|summarize|explain)\b/i;

const calculatorTool: AgentTool = {
  name: "calculator",
  label: "Calculating",
  description: "Evaluates exact arithmetic expressions safely.",
  shouldRun: (ctx) => {
    const expr = extractMathExpression(ctx.query);
    return expr !== null && safeCalculate(expr) !== null;
  },
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const expr = extractMathExpression(ctx.query);
      if (!expr) return null;
      const result = safeCalculate(expr);
      if (result === null) return null;
      return {
        name: "calculator",
        label: "Calculated",
        detail: `${expr} = ${result}`,
        contextBlock: `Exact calculator result:\n${expr} = ${result}\nUse this exact number in your answer.`,
      };
    },
    { name: "tool:calculator", run_type: "tool" }
  ),
};

const dateTimeTool: AgentTool = {
  name: "current_datetime",
  label: "Checking date & time",
  description: "Provides the current server date, day, and time.",
  shouldRun: (ctx) => DATE_TIME_PATTERN.test(ctx.query),
  execute: traceable(
    async (): Promise<ToolResult> => {
      const now = new Date();
      const formatted = now.toLocaleString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZoneName: "short",
      });
      return {
        name: "current_datetime",
        label: "Checked date & time",
        detail: formatted,
        contextBlock: `Current date and time: ${formatted}`,
      };
    },
    { name: "tool:current_datetime", run_type: "tool" }
  ),
};

export const runKnowledgeSearch = traceable(
  async (
    query: string,
    userId: string
  ): Promise<RetrievedChunk[]> => {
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

const knowledgeSearchTool: AgentTool = {
  name: "search_knowledge",
  label: "Searching Knowledge",
  description: "Hybrid BM25 + Cosine RAG search over user notes and PDFs.",
  shouldRun: (ctx) => !ctx.temporary && ctx.query.trim().length > 2,
  execute: async (ctx: ToolContext): Promise<ToolResult | null> => {
    const chunks = await runKnowledgeSearch(ctx.query, ctx.userId);
    if (chunks.length === 0) {
      return {
        name: "search_knowledge",
        label: "Searched Knowledge",
        detail: "No matching notes",
        contextBlock: "",
        chunks: [],
      };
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

export function isExplicitKnowledgeQuery(query: string): boolean {
  return KNOWLEDGE_QUERY_PATTERN.test(query);
}

// Add new tools here (e.g., web_search, url_reader, weather) — the LangGraph runner picks them up automatically.
export const TOOL_REGISTRY: AgentTool[] = [
  calculatorTool,
  dateTimeTool,
  knowledgeSearchTool,
];
