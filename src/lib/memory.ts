/**
 * Persistent User Memory helpers (ChatGPT-style always-on facts & preferences).
 * Uses fast, deterministic extraction (<1ms, zero extra LLM calls).
 */

export const MAX_MEMORIES_PER_USER = 20;
export const MAX_MEMORY_LENGTH = 200;

const MEMORY_PATTERNS: RegExp[] = [
  /(?:remember(?: that)?|don't forget(?: that)?|yaad rakhna(?: ki)?|note that)\s+([^.!?\n]{4,180})/i,
  /\b(my name is\s+[A-Za-z][A-Za-z\s'-]{1,40})/i,
  /\b(call me\s+[A-Za-z][A-Za-z\s'-]{1,30})/i,
  /\b(i prefer\s+[^.!?\n]{3,120})/i,
  /\b(always (?:answer|reply|respond)\s+(?:in\s+)?[^.!?\n]{3,100})/i,
  /\b(keep (?:answers|replies|responses)\s+(?:short|concise|brief|simple|detailed)[^.!?\n]{0,60})/i,
  /\b(i am a\s+[A-Za-z0-9+#.\s-]{3,60})/i,
];

function cleanMemory(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/^[,\s:;-]+|[,\s.;!?-]+$/g, "")
    .trim()
    .slice(0, MAX_MEMORY_LENGTH);
}

/**
 * Extracts explicit preference/profile statements from a sanitized user message.
 * Avoids storing redacted placeholders so secrets never persist into memory.
 */
export function extractMemoryCandidates(sanitizedQuery: string): string[] {
  if (sanitizedQuery.includes("[REDACTED_")) return [];

  const found: string[] = [];
  const seen = new Set<string>();

  for (const pattern of MEMORY_PATTERNS) {
    const match = sanitizedQuery.match(pattern);
    if (!match?.[1]) continue;
    const cleaned = cleanMemory(match[1]);
    if (cleaned.length < 4) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(cleaned);
  }

  return found.slice(0, 2);
}

export function buildMemorySystemContext(memories: string[]): string {
  if (memories.length === 0) return "";
  const list = memories.map((m) => `- ${m}`).join("\n");
  return `Saved user memory (always-on facts & preferences for this user):\n${list}\nFollow these preferences naturally without awkwardly repeating them back.`;
}
