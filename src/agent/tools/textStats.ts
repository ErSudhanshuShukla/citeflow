import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/agent/tools/types";
import { computeTextStats } from "@/agent/helpers/utility";

/**
 * Text Stats Tool — computes exact words, characters, sentences, and reading time.
 */
export const textStatsTool: AgentTool = {
  name: "text_stats",
  label: "Analyzing text",
  description:
    "Counts exact words, characters, sentences, and estimated reading time for a given text. Call whenever the user asks to count words/characters or check text stats on a provided passage.",
  parameters: {
    type: "OBJECT",
    properties: {
      text: {
        type: "STRING",
        description: "The exact text to count words and characters for.",
      },
    },
    required: ["text"],
  },
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const sample =
        typeof ctx.args?.text === "string" ? ctx.args.text.trim() : "";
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
