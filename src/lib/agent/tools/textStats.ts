import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import { computeTextStats, extractTextForStats } from "@/lib/agent/helpers/utility";

/**
 * Text Stats Tool — computes exact words, characters, sentences, and reading time.
 * Examples: "count words in Hello world. CiteFlow is fast!".
 */
export const textStatsTool: AgentTool = {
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
