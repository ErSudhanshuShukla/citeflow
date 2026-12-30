import { traceable } from "langsmith/traceable";
import {
  extractMathExpression,
  safeCalculate,
} from "@/lib/agent/calculator";
import {
  computeTextStats,
  extractPublicUrl,
  extractTextForStats,
  htmlToPlainText,
  tryConvertUnit,
  tryRunDevUtility,
} from "@/lib/agent/utilityTools";
import {
  extractDictionaryWord,
  extractGitHubRepo,
  extractTimezone,
  extractWebSearchQuery,
  formatTimeInZone,
} from "@/lib/agent/webTools";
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

const unitConverterTool: AgentTool = {
  name: "unit_converter",
  label: "Converting units",
  description: "Converts length, weight, temperature, and data size units.",
  shouldRun: (ctx) => tryConvertUnit(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const conv = tryConvertUnit(ctx.query);
      if (!conv) return null;
      return {
        name: "unit_converter",
        label: "Converted units",
        detail: conv.formatted,
        contextBlock: `Exact unit conversion result:\n${conv.formatted}\nUse this exact value in your answer.`,
      };
    },
    { name: "tool:unit_converter", run_type: "tool" }
  ),
};

const textStatsTool: AgentTool = {
  name: "text_stats",
  label: "Analyzing text",
  description: "Counts exact words, characters, sentences, and reading time.",
  shouldRun: (ctx) => extractTextForStats(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const sample = extractTextForStats(ctx.query);
      if (!sample) return null;
      const stats = computeTextStats(sample);
      const summary = `${stats.words} words, ${stats.characters} chars, ${stats.sentences} sentences`;
      return {
        name: "text_stats",
        label: "Analyzed text",
        detail: summary,
        contextBlock: `Exact text statistics:\n- Words: ${stats.words}\n- Characters: ${stats.characters}\n- Characters (no spaces): ${stats.charactersNoSpaces}\n- Sentences: ${stats.sentences}\n- Est. reading time: ${stats.readingTimeSec}s`,
      };
    },
    { name: "tool:text_stats", run_type: "tool" }
  ),
};

const devUtilityTool: AgentTool = {
  name: "dev_utils",
  label: "Running utility",
  description: "Generates UUIDs, encodes/decodes Base64, validates/formats JSON.",
  shouldRun: (ctx) => tryRunDevUtility(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const res = tryRunDevUtility(ctx.query);
      if (!res) return null;
      return {
        name: "dev_utils",
        label: res.action,
        detail: res.detail,
        contextBlock: `Tool result (${res.action}):\n${res.output}\nPresent this exact output cleanly.`,
      };
    },
    { name: "tool:dev_utils", run_type: "tool" }
  ),
};

const webFetchTool: AgentTool = {
  name: "web_fetch",
  label: "Reading webpage",
  description: "Safely fetches readable text from a public HTTP/HTTPS URL.",
  shouldRun: (ctx) => extractPublicUrl(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const url = extractPublicUrl(ctx.query);
      if (!url) return null;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { "User-Agent": "CiteFlowBot/1.0" },
          redirect: "follow",
        });
        if (!res.ok) return null;
        const contentType = res.headers.get("content-type") || "";
        if (
          !contentType.includes("text/") &&
          !contentType.includes("application/json")
        ) {
          return null;
        }
        const raw = await res.text();
        const text = contentType.includes("html")
          ? htmlToPlainText(raw)
          : raw.slice(0, 12_000);
        if (!text) return null;

        const host = new URL(url).hostname;
        return {
          name: "web_fetch",
          label: "Read webpage",
          detail: host,
          contextBlock: `Fetched content from ${url}:\n${text}\nUse this content to answer the user's question accurately.`,
        };
      } finally {
        clearTimeout(timeout);
      }
    },
    { name: "tool:web_fetch", run_type: "tool" }
  ),
};

const timezoneTool: AgentTool = {
  name: "timezone",
  label: "Checking time zone",
  description: "Checks exact current time in cities/zones (IST, UTC, Tokyo, London, NYC, etc.).",
  shouldRun: (ctx) => extractTimezone(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const tz = extractTimezone(ctx.query);
      if (!tz) return null;
      const formatted = formatTimeInZone(tz.zone);
      return {
        name: "timezone",
        label: "Checked time zone",
        detail: `${tz.label}: ${formatted}`,
        contextBlock: `Exact current time in ${tz.label} (${tz.zone}): ${formatted}`,
      };
    },
    { name: "tool:timezone", run_type: "tool" }
  ),
};

const dictionaryTool: AgentTool = {
  name: "dictionary",
  label: "Looking up word",
  description: "Fetches English word definitions, phonetics, and example usage.",
  shouldRun: (ctx) => extractDictionaryWord(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const word = extractDictionaryWord(ctx.query);
      if (!word) return null;
      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as Array<{
        word?: string;
        phonetic?: string;
        meanings?: Array<{
          partOfSpeech?: string;
          definitions?: Array<{ definition?: string; example?: string }>;
        }>;
      }>;
      const entry = data?.[0];
      const lines: string[] = [];
      for (const meaning of (entry?.meanings ?? []).slice(0, 2)) {
        const def = meaning.definitions?.[0];
        if (!def?.definition) continue;
        lines.push(
          `(${meaning.partOfSpeech ?? "word"}) ${def.definition}${def.example ? ` — Example: "${def.example}"` : ""}`
        );
      }
      if (lines.length === 0) return null;

      return {
        name: "dictionary",
        label: "Looked up word",
        detail: `${entry.word ?? word}${entry.phonetic ? ` (${entry.phonetic})` : ""}`,
        contextBlock: `Dictionary result for "${entry.word ?? word}":\n${lines.join("\n")}`,
      };
    },
    { name: "tool:dictionary", run_type: "tool" }
  ),
};

const githubRepoTool: AgentTool = {
  name: "github_repo",
  label: "Fetching GitHub repo",
  description: "Retrieves live stars, forks, language, license, and description for public GitHub repos.",
  shouldRun: (ctx) => extractGitHubRepo(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const repo = extractGitHubRepo(ctx.query);
      if (!repo) return null;
      const res = await fetch(`https://api.github.com/repos/${repo}`, {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "CiteFlowBot/1.0",
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        full_name?: string;
        description?: string | null;
        stargazers_count?: number;
        forks_count?: number;
        open_issues_count?: number;
        language?: string | null;
        license?: { spdx_id?: string } | null;
        pushed_at?: string;
        html_url?: string;
      };
      if (!data.full_name) return null;

      const stars = (data.stargazers_count ?? 0).toLocaleString();
      return {
        name: "github_repo",
        label: "Fetched GitHub repo",
        detail: `${data.full_name} · ★ ${stars}`,
        contextBlock: `GitHub repository ${data.full_name} (${data.html_url}):
- Description: ${data.description || "None"}
- Stars: ${stars}
- Forks: ${(data.forks_count ?? 0).toLocaleString()}
- Open issues: ${(data.open_issues_count ?? 0).toLocaleString()}
- Language: ${data.language || "N/A"}
- License: ${data.license?.spdx_id || "N/A"}
- Last pushed: ${data.pushed_at?.slice(0, 10) || "N/A"}`,
      };
    },
    { name: "tool:github_repo", run_type: "tool" }
  ),
};

const webSearchTool: AgentTool = {
  name: "web_search",
  label: "Searching the web",
  description: "Looks up live topic summaries via DuckDuckGo Instant Answer / Wikipedia.",
  shouldRun: (ctx) => extractWebSearchQuery(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const q = extractWebSearchQuery(ctx.query);
      if (!q) return null;

      const ddgRes = await fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`,
        { signal: AbortSignal.timeout(5000) }
      ).catch(() => null);

      if (ddgRes?.ok) {
        const ddg = (await ddgRes.json()) as {
          Heading?: string;
          AbstractText?: string;
          AbstractURL?: string;
          RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
        };
        const snippets: string[] = [];
        if (ddg.AbstractText) {
          snippets.push(
            `${ddg.Heading ? `${ddg.Heading}: ` : ""}${ddg.AbstractText}${ddg.AbstractURL ? ` (${ddg.AbstractURL})` : ""}`
          );
        }
        for (const item of (ddg.RelatedTopics ?? []).slice(0, 3)) {
          if (item.Text) {
            snippets.push(
              `- ${item.Text}${item.FirstURL ? ` (${item.FirstURL})` : ""}`
            );
          }
        }
        if (snippets.length > 0) {
          return {
            name: "web_search",
            label: "Searched the web",
            detail: q,
            contextBlock: `Web search results for "${q}":\n${snippets.join("\n")}\nCite URLs inline when relevant.`,
          };
        }
      }

      // Wikipedia summary fallback for entity/concept queries
      const wikiRes = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(q.replace(/\s+/g, "_"))}`,
        { signal: AbortSignal.timeout(5000) }
      ).catch(() => null);

      if (wikiRes?.ok) {
        const wiki = (await wikiRes.json()) as {
          title?: string;
          extract?: string;
          content_urls?: { desktop?: { page?: string } };
        };
        if (wiki.extract) {
          const url = wiki.content_urls?.desktop?.page ?? "";
          return {
            name: "web_search",
            label: "Searched the web",
            detail: wiki.title ?? q,
            contextBlock: `Wikipedia summary for "${wiki.title ?? q}":\n${wiki.extract}${url ? `\nSource: ${url}` : ""}`,
          };
        }
      }

      return {
        name: "web_search",
        label: "Searched the web",
        detail: "No instant summary found",
        contextBlock: "",
      };
    },
    { name: "tool:web_search", run_type: "tool" }
  ),
};

// Add new tools here — LangGraph, live AgentSteps UI, and the system prompt all read from this list.
export const TOOL_REGISTRY: AgentTool[] = [
  calculatorTool,
  unitConverterTool,
  textStatsTool,
  devUtilityTool,
  timezoneTool,
  dictionaryTool,
  githubRepoTool,
  webSearchTool,
  webFetchTool,
  dateTimeTool,
  knowledgeSearchTool,
];
