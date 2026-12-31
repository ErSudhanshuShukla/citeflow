# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **CiteFlow**, please **do not** open a public GitHub issue.

Instead, report it privately via email:
- **Email:** `er.sudhanshushukla@gmail.com`

Please include a clear description of the issue, steps to reproduce, and potential impact. You can expect an acknowledgment within 48 hours.

## Security Controls Built Into CiteFlow

- **Authentication & Authorization:** Google OAuth via Auth.js v5 (JWT strategy) with strict `userId` scoping on every database read/write to prevent IDOR.
- **Input & Output Guardrails:** Blocks English, Hinglish, and obfuscated (dot-split / zero-width / soft-hyphen) prompt-injection, jailbreak, and secret-extraction attempts; redacts emails, US/Indian phone numbers, API keys (OpenAI, Gemini, AWS, Groq, GitHub, Slack), database URIs, and `.env` pastes before LLM calls; masks accidental secret leaks on both streamed output and persisted replies.
- **SSRF & Feed Protection:** `web_fetch` blocks localhost, private/reserved IPv4 & IPv6 ranges (including IPv4-mapped IPv6, CGNAT, multicast, and 6to4), embedded credentials, resolves DNS (`dns.lookup`) to block private targets before fetching and after redirects, and caps responses at 2 MB. RSS headline parsing allows only `http://` and `https://` links.
- **Upload Validation:** Strict `.pdf`, `.txt`, and `.md` extension allowlist, `%PDF` magic-byte verification, 4 MB file size cap, burst rate limiting (`assertRateLimit`), and per-user document limits enforced *before* parsing PDF bytes.
- **Rate Limiting & Quotas:** Upstash Redis sliding-window burst limits (`8 req/min`) and daily message quotas (`25/day` UTC), keyed by a **SHA-256 hash of the user's email** so deleting and recreating an account cannot reset limits. Daily quota is charged only after request validation.
- **Safe Calculator:** Uses a bounded recursive-descent parser (never `eval()` or `new Function()`).
- **HTTP Hardening:** Content Security Policy (CSP), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`. Service Worker skips cross-origin and `/api/*` requests.
