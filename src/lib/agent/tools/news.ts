import { traceable } from "langsmith/traceable";
import { extractNewsQuery, parseRssHeadlines } from "@/lib/agent/helpers/web";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";

/**
 * News Tool — fetches top live headlines for a city, region, or topic
 * via the public Google News RSS feed (zero API key required).
 */
export const newsTool: AgentTool = {
  name: "news",
  label: "Fetching news",
  description:
    "Fetches top live news headlines for any city, region, or topic.",
  shouldRun: (ctx) => extractNewsQuery(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const topic = extractNewsQuery(ctx.query);
      if (!topic) return null;

      const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(topic)}&hl=en-IN&gl=IN&ceid=IN:en`;
      const res = await fetch(rssUrl, {
        headers: { "User-Agent": "CiteFlowBot/1.0" },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return null;

      const xml = await res.text();
      const headlines = parseRssHeadlines(xml, 5);
      if (headlines.length === 0) return null;

      const formatted = headlines
        .map(
          (item, idx) =>
            `${idx + 1}. ${item.title}${item.pubDate ? ` (${item.pubDate})` : ""}${item.link ? `\n   Link: ${item.link}` : ""}`
        )
        .join("\n");

      return {
        name: "news",
        label: "Fetched news",
        detail: `${headlines.length} headlines for ${topic}`,
        contextBlock: `Top live news headlines for "${topic}":\n${formatted}\nSummarize these clearly with clickable source links.`,
      };
    },
    { name: "tool:news", run_type: "tool" }
  ),
};
