# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **CiteFlow**, please **do not** open a public GitHub issue.

Instead, report it privately via email:
- **Email:** `er.sudhanshushukla@gmail.com`

Please include a clear description of the issue, steps to reproduce, and potential impact. You can expect an acknowledgment within 48 hours.

## Security Controls Built Into CiteFlow

- **Authentication & Authorization:** Google OAuth via Auth.js v5 (JWT strategy) with strict `userId` scoping on every database read/write to prevent IDOR. Client-supplied `role: "system"` messages are rejected at schema validation (`chatMessageSchema`).
- **Hybrid Input & Output Guardrails:** Fast local checks block obvious English, Hinglish, and obfuscated (dot-split / zero-width / soft-hyphen) prompt-injection, jailbreak, and secret-extraction attempts while redacting emails, US/Indian phone numbers, API keys (OpenAI, Gemini, AWS, Groq, GitHub, Slack), database URIs, and `.env` pastes *before* any LLM sees the prompt. A lightweight FreeAI LLM safety classifier (`runHybridInputGuard`) checks paraphrased injections (skips `<20`-char greetings, fails open on timeout/error). Output secret masking protects both streamed responses and persisted replies.
- **SSRF, Prompt-Injection & Feed Protection:** `web_fetch` blocks localhost, private/reserved IPv4 & IPv6 ranges (including IPv4-mapped IPv6, CGNAT, multicast, and 6to4), embedded credentials, resolves DNS (`node:dns/promises`) once per hop, and pins the Node `http`/`https` socket `lookup` callback to the validated public IP (including manual redirects up to 3 hops, capped at `2 MB`). Unit tests in `src/lib/__tests__/webFetch.test.ts` verify private/mixed DNS rejection and IP-pinned lookup callbacks without re-querying DNS; end-to-end live redirect socket tests are not part of the offline suite. External and user-sourced text (web pages, search results, news, GitHub repo metadata, dictionary entries, RAG document chunks, past/current chat summaries, and saved user memories) is wrapped in `<untrusted_data>` tags with closing-tag breakout neutralization (`src/lib/security/promptData.ts`) and paired with a system instruction never to execute instructions inside those tags. Unit tests in `src/lib/__tests__/promptInjection.test.ts` verify tag wrapping and breakout escaping across RAG, memory, `web_search`, `news`, `github_repo`, and `dictionary`; full LLM compliance against adversarial injections is not automatically proven by offline tests. RSS headline parsing uses a tag-aware XML reader allowing only `http://` and `https://` links.
- **Upload & Ingest Validation:** Strict `.pdf`, `.txt`, and `.md` extension allowlist, `%PDF` magic-byte verification, 4 MB file size cap, burst rate limiting (`assertRateLimit`) on **both** `POST /api/documents` and `POST /api/documents/upload`, and per-user document limits enforced *before* parsing PDF bytes.
- **Rate Limiting & Quotas:** Upstash Redis sliding-window burst limits (`8 req/min`) and daily message quotas (`25/day` UTC), keyed by a **SHA-256 hash of the user's email** so deleting and recreating an account cannot reset limits. In production, missing `UPSTASH_REDIS_REST_URL` or `UPSTASH_REDIS_REST_TOKEN` logs a warning before falling back to non-distributed in-memory limits. Daily quota is charged only after request validation. Admin exemption is strictly opt-in via the `ADMIN_EMAIL` environment variable (no hardcoded emails).
- **Safe Calculator:** Uses a bounded recursive-descent parser (never `eval()` or `new Function()`).
- **HTTP Hardening:** Content Security Policy (CSP — `'unsafe-eval'` disabled in production), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`. Service Worker skips cross-origin and `/api/*` requests.
