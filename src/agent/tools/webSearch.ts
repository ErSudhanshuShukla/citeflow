import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/agent/tools/types";

const FETCH_HEADERS = {
  "User-Agent": "CiteFlow/1.0 (https://github.com/ErSudhanshuShukla/citeflow)",
};

/**
 * Web Search Tool — looks up live topic summaries via DuckDuckGo Instant Answer,
 * falling back to Wikipedia REST summaries for entity/concept queries.
 */
export const webSearchTool: AgentTool = {
  name: "web_search",
  label: "Searching the web",
  description:
    "Searches the web or fetches a Wikipedia summary. Call whenever the user asks to search/look up a topic or asks for information/summary from Wikipedia (even for well-known topics).",
  parameters: {
    type: "OBJECT",
    properties: {
      query: {
        type: "STRING",
        description: "Clean search topic or entity name, e.g. 'YouTube', 'LangGraph'.",
      },
    },
    required: ["query"],
  },
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const q =
        typeof ctx.args?.query === "string" ? ctx.args.query.trim() : "";
      if (!q) return null;

      const ddgRes = await fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`,
        { headers: FETCH_HEADERS, signal: AbortSignal.timeout(5000) }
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
          const heading = ddg.Heading ? `${ddg.Heading}: ` : "";
          const link = ddg.AbstractURL ? ` (${ddg.AbstractURL})` : "";
          snippets.push(`${heading}${ddg.AbstractText}${link}`);
        }
        for (const item of (ddg.RelatedTopics ?? []).slice(0, 3)) {
          if (item.Text) {
            const link = item.FirstURL ? ` (${item.FirstURL})` : "";
            snippets.push(`- ${item.Text}${link}`);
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

      const wikiRes = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(q.replace(/\s+/g, "_"))}`,
        { headers: FETCH_HEADERS, signal: AbortSignal.timeout(5000) }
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
