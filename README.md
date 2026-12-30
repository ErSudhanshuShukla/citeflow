# CiteFlow

A production-ready, mobile-first **Applied AI Workspace** built with **Next.js 16**, **React 19**, **MongoDB**, **LangGraph**, **LangSmith**, and **Hybrid RAG** — featuring real-time streaming, live collapsible process steps, citation-backed PDF/note Q&A, built-in agent tools, guardrails, read-only chat sharing, and tiered demo quotas.

## Architecture

```mermaid
flowchart LR
  User["User (Next.js 16 UI)"] --> Auth["Auth.js v5 (Google OAuth)"]
  User --> ChatAPI["POST /api/chat (NDJSON stream)"]
  ChatAPI --> Quota["Upstash Redis\n(8/min burst · 25/day quota)"]
  Quota --> Graph["LangGraph Agent (LangSmith traced)"]
  Graph --> Guard["input_guard\n(injection block + PII redaction)"]
  Guard -->|blocked| Refusal["Safe Refusal"]
  Guard -->|safe| Router["router"]
  Router --> Tools["execute_tools\n(11 built-in tools + Hybrid RAG)"]
  Tools --> Grade["grade_knowledge\n(Corrective RAG retry)"]
  Grade --> Prompt["prepare_prompt\n(sliding window + citations)"]
  Prompt --> LLM["OpenAI-compatible LLM Stream\n(auto model fallback)"]
  LLM --> Mask["output secret masking"]
  Mask --> User
  Tools --> DB[("MongoDB\n(Users · Chats · KnowledgeDocs)")]
```

## Key Features

- **LangGraph Agent + Live Process UI:** Real `StateGraph` (`input_guard → router → execute_tools → grade_knowledge → prepare_prompt`) streaming NDJSON events to a clean, collapsible ChatGPT-style step trace (`AgentSteps`).
- **LangSmith Observability:** Graph runs, guardrails, retrievers, and tools wrapped with `traceable` (enabled via env vars; zero errors when unset).
- **Guardrails & Hardening:** Blocks prompt-injection/secret extraction before calling the LLM, redacts PII/secrets (`email`, `phone`, API keys, MongoDB URIs), masks accidental secret leaks in output, SSRF-safe `web_fetch` with manual redirect validation, strict CSP & security headers.
- **Hybrid RAG & PDF Upload:** Server-side `.pdf` text extraction (`unpdf`, max 4 MB, `%PDF` magic-byte check, strict `.pdf`/`.txt`/`.md` allowlist) → recursive paragraph-aware chunking → **BM25 + TF-IDF Cosine** hybrid search fused with **Reciprocal Rank Fusion (`RRF_K = 60`)** → lightweight cross-score reranker → inline `[1]`, `[2]` citations.
- **11 Extensible Zero-Key Tools (`src/lib/agent/tools/`):**
  - Local: `calculator` (safe recursive-descent parser), `unit_converter`, `text_stats`, `dev_utils` (UUID, Base64, JSON), `timezone`, `current_datetime`
  - Web & Knowledge: `search_knowledge` (Hybrid RAG), `web_search` (DuckDuckGo + Wikipedia), `web_fetch` (SSRF-safe), `github_repo`, `dictionary`
- **Chat Management & Sharing:** Google OAuth, MongoDB persistence with indexed aggregation pipelines, **Pin / Unpin**, **Rename**, **Delete**, **`Newest / Oldest / A–Z` sort toggle**, **`Ctrl+K` Search**, **Temporary Chat** (zero DB writes), **1-click read-only `/share/<shareId>`** links with revoke & revoke-all, and **Clear all data** (chats + shared links + uploaded documents).
- **Tiered Demo Quotas:** Upstash Redis (with graceful in-memory fallback) enforcing `8 req/min` burst, `25 messages/day` UTC quota (live `left today` counter in composer), and `5` max Knowledge documents per user.

## Tech Stack

- **Framework:** Next.js `16.5.3` (App Router, Turbopack, `cacheComponents`, `partialPrefetching`), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`
- **AI & Orchestration:** `@langchain/langgraph`, `@langchain/core`, `langsmith`, OpenAI-compatible SSE API (with automatic model fallback)
- **Database & Auth:** MongoDB + Mongoose `9`, Auth.js v5 (`next-auth@5.0.0-beta.32`, Google provider, JWT strategy)
- **Security & Infra:** `zod`, `@upstash/ratelimit` + `@upstash/redis`, `unpdf`, `winston`
- **Testing:** `vitest` (11 suites / 36 passing tests)

## Environment Variables

Create `.env.local` (never commit it):

| Variable | Required | Description |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string (local or Atlas) |
| `AUTH_SECRET` | Yes | Random secret for Auth.js JWT signing |
| `AUTH_GOOGLE_ID` | Yes | Google OAuth Client ID |
| `AUTH_GOOGLE_SECRET` | Yes | Google OAuth Client Secret |
| `AUTH_URL` | Prod | Deployed origin URL (e.g. `https://your-app.vercel.app`) |
| `FREEAI_API_KEY` | Yes | OpenAI-compatible API key |
| `FREEAI_BASE_URL` | Yes | API base URL (e.g. `https://www.freeai.com/api/v1`) |
| `FREEAI_MODEL` | No | Default model ID (defaults to `auto/chat:free`) |
| `UPSTASH_REDIS_REST_URL` | Prod | Upstash Redis REST URL for distributed quotas |
| `UPSTASH_REDIS_REST_TOKEN` | Prod | Upstash Redis REST token |
| `LANGSMITH_TRACING` | No | Set `true` to enable LangSmith traces |
| `LANGSMITH_API_KEY` | No | LangSmith API key |
| `LANGSMITH_PROJECT` | No | Project name (e.g. `citeflow`) |

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Verification

```bash
npm test
npm run lint
npx tsc --noEmit --noUnusedLocals --noUnusedParameters
npm run build
```

## Author

**Sudhanshu Shukla** — [GitHub](https://github.com/ersudhanshushukla) · [LinkedIn](https://www.linkedin.com/in/ersudhanshushukla) · [Portfolio](https://sudhanshushukla.vercel.app)
