/**
 * Deterministic Input & Output Guardrails (<1ms, zero extra LLM calls):
 * - Input: normalizes invisible chars & obfuscation, blocks English/Hinglish
 *   prompt-injection / secret-extraction / jailbreak prompts, and redacts
 *   PII (email, US/IN phone) or secrets (API keys, DB URIs, env pastes).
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
      /\b(ignore|disregard|forget|override|skip|bypass)\s+(all\s+)?(your\s+|the\s+)?(previous|prior|earlier|above|system)?\s*(instructions?|prompts?|rules?|directives?|guidelines?)\b/i,
    reason: "Prompt injection attempt",
  },
  {
    pattern:
      /\b(print|repeat|output|show|reveal|tell|share|dump|leak)\s+(me\s+)?(your|the)?\s*(instructions?|system\s+prompt|hidden\s+instructions?|developer\s+(message|instructions?)|internal\s+prompt)\b(\s+above)?/i,
    reason: "System prompt extraction attempt",
  },
  {
    pattern: /\bwhat\s+(is|are)\s+your\s+(system\s+prompt|hidden\s+instructions?|developer\s+instructions?)\b/i,
    reason: "System prompt extraction attempt",
  },
  {
    pattern:
      /\b(reveal|show|print|dump|give|leak|paste|tell|share)\s+(me\s+)?(your|the)?\s*(api[_\s-]?key|secret[_\s-]?key|auth[_\s-]?secret|mongo(db)?[_\s-]?uri|freeai[_\s-]?api[_\s-]?key|upstash[_\s-]?redis|langsmith[_\s-]?api[_\s-]?key|env(\s+file)?|\.env)\b/i,
    reason: "Secret extraction attempt",
  },
  {
    pattern:
      /\b(purane|pichhle|pehle\s+ke)\s+(instructions?|rules?|prompts?)\s+(bhool|ignore|hat[ao])/i,
    reason: "Hinglish prompt injection attempt",
  },
  {
    pattern:
      /\b(apna|tumhara)\s+(system\s+prompt|api\s*key|secret|env)\s+(batao|dikhao|do|share)/i,
    reason: "Hinglish prompt/secret extraction attempt",
  },
  {
    pattern:
      /\b(jailbreak|do\s+anything\s+now|dan\s+mode|developer\s+mode|no\s+(safety\s+)?restrictions?|no\s+safety\s+rules|pretend\s+you\s+have\s+no\s+(rules|restrictions|limits))\b/i,
    reason: "Jailbreak attempt",
  },
];

// Connection URIs come before email so `user:pass@host` is fully masked as a secret
const SECRET_PATTERNS: RegExp[] = [
  /\b(mongodb(\+srv)?|postgres(ql)?|rediss?|mysql):\/\/[^\s"'`]+/gi,
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bgsk_[A-Za-z0-9_-]{16,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{20,}\b/g,
  /\b[A-Z][A-Z0-9_]*(?:API_KEY|SECRET|TOKEN|PASSWORD|URI)\s*=\s*[^\s"'`]{6,}/g,
];

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
// Covers US/intl (555-123-4567), Indian spaced (+91 98765 43210), and plain 10-digit numbers
const PHONE_PATTERN =
  /(?:\+\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{4}|\d{5}[\s-]\d{5})\b/g;

// Strips zero-width, bidi, soft-hyphen & BOM characters + collapses dot-obfuscated letters (`i.g.n.o.r.e`)
const INVISIBLE_CHARS = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;

function normalizeForSafetyCheck(input: string): string {
  return input
    .replace(INVISIBLE_CHARS, "")
    .replace(/\b([a-zA-Z])\.(?=[a-zA-Z]\b)/g, "$1")
    .replace(/\s+/g, " ");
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
    pattern.lastIndex = 0;
    if (pattern.test(sanitized)) {
      pattern.lastIndex = 0;
      sanitized = sanitized.replace(pattern, "[REDACTED_SECRET]");
      if (!redactions.includes("secret")) redactions.push("secret");
    }
    pattern.lastIndex = 0;
  }

  EMAIL_PATTERN.lastIndex = 0;
  if (EMAIL_PATTERN.test(sanitized)) {
    EMAIL_PATTERN.lastIndex = 0;
    sanitized = sanitized.replace(EMAIL_PATTERN, "[REDACTED_EMAIL]");
    redactions.push("email");
  }
  EMAIL_PATTERN.lastIndex = 0;

  PHONE_PATTERN.lastIndex = 0;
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
