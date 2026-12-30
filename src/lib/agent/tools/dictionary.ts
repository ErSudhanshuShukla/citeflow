import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import { extractDictionaryWord } from "@/lib/agent/helpers/web";

/**
 * Dictionary Tool — fetches definitions, phonetics, and example usage
 * from the free, keyless dictionaryapi.dev endpoint.
 */
export const dictionaryTool: AgentTool = {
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

      // Keep top 2 meanings to preserve prompt budget
      for (const meaning of (entry?.meanings ?? []).slice(0, 2)) {
        const def = meaning.definitions?.[0];
        if (!def?.definition) continue;
        const example = def.example ? ` — Example: "${def.example}"` : "";
        lines.push(`(${meaning.partOfSpeech ?? "word"}) ${def.definition}${example}`);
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
