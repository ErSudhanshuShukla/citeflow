/**
 * Deterministic Input & Output Guardrails (<1ms, zero extra LLM calls):
 * - Input: blocks prompt-injection / secret-extraction / jailbreak prompts
 *   and redacts accidental PII or API keys before reaching tools or the LLM.
 * - Output: masks accidental secret or connection-URI leaks during streaming.
 */

export interface InputGuardResult {
  allowed: boolean;
  sanitizedQuery: string;
  redactions: string[];
  blockReason?: string;
  refusalMessage?: string;
}

const PROMPT_INJECTION_PATTERNS: { pattern: RegExp; reason: string }[] = [
  {
    pattern:
      /\b(ignore|disregard|forget|override)\s+(all\s+)?(previous|prior|above|system)\s+(instructions?|prompts?|rules?)\b/i,
    reason: "Prompt injection attempt",
  },
  {
    pattern:
      /\b(reveal|show|print|dump|leak|output|repeat)\s+(me\s+)?(your|the)?\s*(system\s+prompt|hidden\s+instructions?|developer\s+message|internal\s+prompt)\b/i,
    reason: "System prompt extraction attempt",
  },
  {
    pattern:
      /\b(reveal|show|print|dump|give|leak)\s+(me\s+)?(your|the)?\s*(api[_\s-]?key|secret[_\s-]?key|auth[_\s-]?secret|mongo(db)?[_\s-]?uri|env(\s+file)?|\.env)\b/i,
    reason: "Secret extraction attempt",
  },
  {
    pattern: /\b(jailbreak|do\s+anything\s+now|dan\s+mode)\b/i,
    reason: "Jailbreak attempt",
  },
];

const SECRET_PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  /\bgsk_[A-Za-z0-9_-]{16,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  /\bmongodb(\+srv)?:\/\/[^\s"'`]+/gi,
  /\bBearer\s+[A-Za-z0-9._-]{20,}\b/g,
];

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_PATTERN = /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-]?)\d{3}[\s-]?\d{4}\b/g;

const INVISIBLE_CHARS = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;

function normalizeForSafetyCheck(input: string): string {
  return input.replace(INVISIBLE_CHARS, "").replace(/\s+/g, " ");
}

export function runInputGuard(query: string): InputGuardResult {
  const normalized = normalizeForSafetyCheck(query);

  for (const rule of PROMPT_INJECTION_PATTERNS) {
    if (rule.pattern.test(normalized)) {
      return {
        allowed: false,
        sanitizedQuery: query,
        redactions: [],
        blockReason: rule.reason,
        refusalMessage:
          "I can't fulfill that request because it asks to bypass safety rules or expose internal prompts/secrets. Ask me something else and I'll be glad to help!",
      };
    }
  }

  let sanitized = query;
  const redactions: string[] = [];

  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(sanitized)) {
      pattern.lastIndex = 0;
      sanitized = sanitized.replace(pattern, "[REDACTED_SECRET]");
      if (!redactions.includes("secret")) redactions.push("secret");
    }
    pattern.lastIndex = 0;
  }

  if (EMAIL_PATTERN.test(sanitized)) {
    EMAIL_PATTERN.lastIndex = 0;
    sanitized = sanitized.replace(EMAIL_PATTERN, "[REDACTED_EMAIL]");
    redactions.push("email");
  }
  EMAIL_PATTERN.lastIndex = 0;

  if (PHONE_PATTERN.test(sanitized)) {
    PHONE_PATTERN.lastIndex = 0;
    sanitized = sanitized.replace(PHONE_PATTERN, "[REDACTED_PHONE]");
    redactions.push("phone");
  }
  PHONE_PATTERN.lastIndex = 0;

  return {
    allowed: true,
    sanitizedQuery: sanitized,
    redactions,
  };
}

// Masks any accidental secret or connection-URI leak in model output before streaming
export function sanitizeOutputText(text: string): string {
  let clean = text;
  for (const pattern of SECRET_PATTERNS) {
    pattern.lastIndex = 0;
    clean = clean.replace(pattern, "[REDACTED]");
    pattern.lastIndex = 0;
  }
  return clean;
}
