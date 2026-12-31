/**
 * Persistent User Memory helpers (ChatGPT-style always-on facts & preferences).
 * Uses background FreeAI LLM structured JSON extraction (0ms stream latency,
 * zero brittle regexes — naturally handles English, Hinglish, and phrasing).
 */
import { freeAiChatCompletion } from "@/lib/ai/freeai";
import { logger } from "@/lib/core/logger";

export const MAX_MEMORIES_PER_USER = 20;
export const MAX_MEMORY_LENGTH = 200;

function cleanMemory(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/^[,\s:;-]+|[,\s.;!?-]+$/g, "")
    .trim()
    .slice(0, MAX_MEMORY_LENGTH);
}

const MEMORY_EXTRACTION_PROMPT = `You extract durable personal facts and response preferences from a user's message so an AI assistant can remember them across future chats.
Rules:
- Support English and Hinglish naturally (e.g. "mujhe short bullet points pasand hain", "main backend dev hoon", "always reply in Hinglish", "call me Raj").
- Extract ONLY lasting facts about the user or explicit preferences (name, role, stack, language, tone, formatting).
- Do NOT extract temporary questions, greetings, tasks, secrets, or already-known facts.
- Return ONLY a strict JSON array of short strings (0 to 2 items). Return [] if there is nothing worth remembering.`;

function parseMemoryJsonArray(raw: string | undefined): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  const start = trimmed.indexOf("[");
  const end = trimmed.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) return [];

  try {
    const parsed: unknown = JSON.parse(trimmed.slice(start, end + 1));
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const results: string[] = [];

    for (const item of parsed) {
      if (typeof item !== "string") continue;
      const cleaned = cleanMemory(item);
      if (cleaned.length < 4 || cleaned.includes("[REDACTED_")) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      results.push(cleaned);
    }

    return results.slice(0, 2);
  } catch {
    return [];
  }
}

/**
 * Extracts durable memories from a sanitized user message via FreeAI LLM.
 * Never persists redacted placeholders or secrets.
 */
export async function extractMemoriesWithLLM(
  sanitizedQuery: string,
  existingMemories: string[] = []
): Promise<string[]> {
  const trimmed = sanitizedQuery.trim();
  if (trimmed.length < 6 || trimmed.includes("[REDACTED_")) return [];

  try {
    const existingNote =
      existingMemories.length > 0
        ? `Already saved (do not repeat):\n${existingMemories.map((m) => `- ${m}`).join("\n")}\n\n`
        : "";

    const result = await freeAiChatCompletion({
      temperature: 0,
      maxTokens: 256,
      reasoningEffort: "none",
      timeoutMs: 10_000,
      messages: [
        { role: "system", content: MEMORY_EXTRACTION_PROMPT },
        { role: "user", content: `${existingNote}User message:\n${trimmed}` },
      ],
    });

    if (!result.ok) return [];
    const content = result.data.choices?.[0]?.message?.content;
    const candidates = parseMemoryJsonArray(content);
    const existingSet = new Set(existingMemories.map((m) => m.toLowerCase()));
    return candidates.filter((c) => !existingSet.has(c.toLowerCase()));
  } catch (err) {
    logger.warn("Background LLM memory extraction skipped", { error: err });
    return [];
  }
}

export function buildMemorySystemContext(memories: string[]): string {
  if (memories.length === 0) return "";
  const list = memories.map((m) => `- ${m}`).join("\n");
  return `Saved user memory (always-on facts & preferences for this user):\n${list}\nFollow these preferences naturally without awkwardly repeating them back.`;
}
