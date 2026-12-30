# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **CiteFlow**, please **do not** open a public GitHub issue.

Instead, report it privately via email:
- **Email:** `er.sudhanshushukla@gmail.com`

Please include a clear description of the issue, steps to reproduce, and potential impact. You can expect an acknowledgment within 48 hours.

## Security Controls Built Into CiteFlow

- **Authentication & Authorization:** Google OAuth via Auth.js v5 (JWT strategy) with strict `userId` scoping on every database read/write to prevent IDOR.
- **Input & Output Guardrails:** Prompt-injection and secret-extraction blocking, PII/API-key redaction before LLM calls, and output secret masking.
- **SSRF Protection:** `web_fetch` blocks localhost, private/reserved IPv4 & IPv6 ranges (including IPv4-mapped IPv6 and CGNAT), embedded credentials, and re-validates redirects manually.
- **Upload Validation:** Strict `.pdf`, `.txt`, and `.md` extension allowlist, `%PDF` magic-byte verification, 4 MB file size cap, and per-user document limits.
- **Rate Limiting & Quotas:** Upstash Redis sliding-window burst limits and daily message quotas.
- **HTTP Hardening:** Content Security Policy (CSP), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
