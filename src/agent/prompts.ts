import { TOOL_REGISTRY } from "@/agent/tools";
import { UNTRUSTED_DATA_INSTRUCTION } from "@/lib/security/promptData";

export const CAPABILITIES_SUMMARY = TOOL_REGISTRY.map((t) =>
  t.name.replace(/_/g, " ")
).join(", ");

export const DEFAULT_SYSTEM_PROMPT = `You are CiteFlow, a helpful, concise AI assistant. Answer the user directly using any reference context provided below. Reply in the same language and script as the user's latest message, unless a saved preference says otherwise. You have ${TOOL_REGISTRY.length} built-in capabilities (${CAPABILITIES_SUMMARY}); mention them only when asked, and never output tool/function call syntax.\n${UNTRUSTED_DATA_INSTRUCTION}`;

export const TOOL_REASONS: Record<string, string> = {
  calculator: "detected math expression",
  unit_converter: "detected unit conversion",
  text_stats: "requested word/character stats",
  dev_utils: "requested dev utility",
  timezone: "asked time for a city/zone",
  current_datetime: "asked current date/time",
  dictionary: "asked word definition",
  github_repo: "detected GitHub repo",
  weather: "asked live weather",
  news: "asked live headlines",
  web_search: "needed web/Wikipedia summary",
  web_fetch: "detected URL to read",
  search_past_chats: "referenced earlier chats",
  search_knowledge: "checking saved notes & PDFs",
};

export function buildCapabilitiesPrompt(): string {
  const list = TOOL_REGISTRY.map(
    (t) => `- ${t.name.replace(/_/g, " ")}: ${t.description}`
  ).join("\n");
  return `When asked about your capabilities, mention these built-in features:\n${list}`;
}

/**
 * Broadens a weak query for a second RAG pass (Corrective RAG without extra LLM calls).
 */
export function refineQuery(rawQuery: string): string {
  return rawQuery
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(
      /\b(what|where|when|which|who|how|why|can|could|tell|explain|summarize|from|my|notes?|pdf|document|file|about|please|give|show|is|are|was|were|the|and|for)\b/g,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
}
