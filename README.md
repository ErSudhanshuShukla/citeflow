# CiteFlow

A production-ready, mobile-first **Applied AI Workspace** built with **Next.js 16**, **React 19**, **MongoDB**, **LangGraph**, **LangSmith**, and **Hybrid RAG**.  
It combines real-time streaming chat, citation-backed PDF/note Q&A, **14 modular zero-key agent tools**, **input/output guardrails**, **dual memory** (persistent preferences + cross-chat retrieval), read-only public chat sharing, and **Upstash Redis tiered quotas** with a clean, responsive UI.

---

## Architecture

```mermaid
flowchart LR
  User["User (Next.js 16 UI)"] --> Auth["Auth.js v5 (Google OAuth)"]
  User --> ChatAPI["POST /api/chat (NDJSON stream)"]
  ChatAPI --> Quota["Upstash Redis\n(8/min burst · 25/day quota · admin bypass)"]
  Quota --> Graph["LangGraph StateGraph (LangSmith traced)"]
  Graph --> Guard["input_guard\n(injection block + PII redaction)"]
  Guard -->|blocked| Refusal["Safe Refusal (0 LLM tokens)"]
  Guard -->|safe| Router["router"]
  Router --> Tools["execute_tools\n(14 single-file tools)"]
  Tools --> Grade["grade_knowledge\n(Corrective RAG retry)"]
  Grade --> Prompt["prepare_prompt\n(Memory + tools + citations + window)"]
  Prompt --> LLM["OpenAI-compatible LLM Stream\n(auto model fallback)"]
  LLM --> Mask["Output Secret Masking"]
  Mask --> User
  Tools --> DB[("MongoDB\n(Users · Chats · KnowledgeDocs)")]
```

---

## What Was Used & Why

| Layer | Technology | Why It Was Chosen |
| --- | --- | --- |
| **Framework & UI** | Next.js `16.5.3` (App Router, Turbopack, `cacheComponents`, `partialPrefetching`), React `19.3.1`, Tailwind CSS `4.3.5` | Fast streaming SSR/PPR for public `/share/[shareId]` pages, clean App Router API routes, zero-runtime utility styling. |
| **Auth** | Auth.js v5 (`next-auth@5.0.0-beta.32`, Google OAuth, JWT strategy) | Secure, passwordless login without managing session DB lookups on every API call. |
| **Database** | MongoDB + Mongoose `9.14.2` (compound & partial indexes + aggregation pipelines) | Flexible document storage for chat histories, chunked RAG docs, and user memories. Sidebar list uses an aggregation pipeline returning metadata only (never message bodies). |
| **Agent Orchestration** | `@langchain/langgraph` + `@langchain/core` | Turns chat handling into a clear, stateful graph (`input_guard → router → execute_tools → grade_knowledge → prepare_prompt`) with live step streaming to the UI. |
| **Observability** | `langsmith` (`traceable`) | Traces every graph run, guardrail check, retriever call, and tool execution with latency/errors (opt-in via env vars; zero impact when disabled). |
| **Guardrails** | Deterministic input/output rules (`src/lib/agent/guardrails.ts`) | `<1ms` latency and **zero extra LLM calls** — blocks prompt-injection / secret-extraction attempts, redacts PII/keys before calling the LLM, and masks accidental secret leaks on output. |
| **Hybrid RAG** | Custom recursive chunker + **BM25 + TF-IDF Cosine** + **RRF (`k=60`)** + reranker (`src/lib/rag.ts`) | Pure TypeScript, zero vector-DB cost. BM25 catches exact terms/error codes, Cosine captures broader overlap, RRF fuses both, and reranking boosts phrase/title hits for `[1]`, `[2]` citations. |
| **PDF Upload** | `unpdf` (`src/app/api/documents/upload/route.ts`) | Serverless-friendly PDF text extraction on Vercel with zero external S3 storage cost, `%PDF` magic-byte check, strict `.pdf`/`.txt`/`.md` allowlist, and 4 MB cap. |
| **Rate Limiting & Quotas** | `@upstash/ratelimit` + `@upstash/redis` (with local in-memory fallback) | Protects the free LLM tier on serverless deployments (`8 req/min` burst, `25 messages/day` UTC quota keyed by **SHA-256 email hash** to prevent delete/recreate reset, `5` docs cap, admin email exempt). |
| **Validation & Errors** | `zod` + custom `AppError` hierarchy + `winston` | Rejects malformed payloads before DB/LLM calls, returns safe JSON errors with `Retry-After` on `429`, and logs structured server diagnostics (file logs skipped on Vercel). |
| **Testing & Evals** | `vitest@5` (13 suites / 49 tests) + `npm run eval` | Fast TypeScript unit tests & eval suite covering RAG (`Recall@1=83%`, `Recall@3=100%`, `MRR=0.92`), tool routing (`100%`), guardrails (`100%` block / `0%` FPR), stream stop/abort & edit truncation, SSRF checks, validators, PDF upload rules, memory extraction, and SHA-256 quotas. |

---

## Key Features

### Agentic Workflow & Live Process UI
- **LangGraph pipeline:** `input_guard → router → execute_tools → grade_knowledge (Corrective RAG retry) → prepare_prompt`.
- **Collapsible `AgentSteps` trace:** Shows ChatGPT-style live steps while running (`Checking safety`, `Searching Knowledge`, `Calculating`, `Writing answer`) with real per-step timings, tool selection reasons, prepared context summary, and model used — collapsing cleanly when complete.
- **On-demand capabilities prompt:** Reads from `TOOL_REGISTRY` only when the user asks about capabilities/tools, keeping everyday prompts lean so free models don't echo tool-call syntax.

### 14 Single-File Zero-Key Tools (`src/lib/agent/tools/`)
Each tool lives in its own focused, documented file:
- **Local / Compute:** `calculator` (safe recursive-descent parser, no `eval`), `unitConverter`, `textStats`, `devUtils` (UUID, Base64, JSON), `timezone`, `currentDateTime`
- **Web & External:** `webSearch` (DuckDuckGo + Wikipedia fallback), `webFetch` (SSRF-safe with manual redirect check), `weather` (Open-Meteo live city/region forecast), `news` (Google News RSS headlines), `githubRepo`, `dictionary`
- **Memory & RAG:** `searchKnowledge` (Hybrid BM25 + Cosine RAG), `searchPastChats` (cross-chat retrieval)

### Dual Memory System
1. **Persistent User Memory (`User.memories[]`):** Captures explicit preferences (*"Remember that I prefer TypeScript"*, *"Always answer in Hinglish"*) and injects them into every non-temporary chat. Managed via the **`Memory`** modal (`New chat → Knowledge → Memory → Shared links`) with `+ Add`, confirm dialogs, `Clear all`, and a `20` item / `200` character limit.
2. **Reactive Cross-Chat Search (`search_past_chats`):** Searches the user's previous 20 saved chats when earlier discussions are referenced (skipped in Temporary Chat mode and excludes the active chat).

### Chat Management, Sharing & Security
- **Chat Controls:** Pin/Unpin, Rename, Delete, `Newest / Oldest / A–Z` sort toggle, `Ctrl+K` Search, **Temporary Chat** (zero DB writes), **Edit & resend** user messages, **clickable citation preview pills**, scroll-to-bottom button, tool-powered starter prompts, and offline/daily-limit status banner.
- **Read-Only Sharing:** 1-click copy link (`/share/<shareId>`), `Shared links` table modal, instant revoke & revoke-all with confirmation dialogs, token regex validation before DB lookup.
- **Full Data Control:** **`Clear all data`** (chats + shared links + Knowledge docs + saved memories) and **`Delete account`** (wipes user profile + all owned data + signs out).
- **Hardening:** Strict CSP & security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`), `userId` scoping on every query/mutation (IDOR-safe), SSRF redirect protection, and zero secrets in client bundles.
- **Installable PWA:** Ships with `/manifest.webmanifest` and a minimal network-first service worker (`/sw.js`) so CiteFlow installs cleanly on mobile and desktop.

---

## Project Structure

```text
src/
├── auth.ts                        # Auth.js v5 (Google OAuth + JWT)
├── app/
│   ├── page.tsx                   # Main workspace controller
│   ├── layout.tsx / error.tsx / not-found.tsx / globals.css / icon.svg
│   ├── share/[shareId]/page.tsx   # Public read-only chat (PPR)
│   └── api/
│       ├── auth/[...nextauth]/
│       ├── chat/                  # NDJSON stream (LangGraph + Guardrails + Quotas)
│       ├── chats/                 # CRUD, share/revoke, clear-all-data
│       ├── documents/             # Knowledge CRUD + PDF upload (unpdf)
│       ├── usage/                 # Daily quota status
│       ├── user/                  # account, memory, preferences
│       └── health/                # Liveness & DB check
├── components/                    # Modular UI (Sidebar, ChatComposer, AgentSteps, Modals)
├── hooks/
│   ├── useChatWorkspace.ts        # Streaming, CRUD, and quota state
│   └── useDialogBehavior.ts       # Shared useEscapeKey & useClickOutside hooks
├── models/                        # Mongoose schemas (User, Chat, Document)
├── types/                         # Shared TS interfaces
└── lib/
    ├── agent/
    │   ├── graph.ts               # LangGraph pipeline
    │   ├── guardrails.ts          # Input/output safety rules
    │   ├── helpers/               # Pure helpers (calculator, utility, web)
    │   └── tools/                 # index.ts, types.ts + 14 single-file tools
    ├── rag.ts / memory.ts / rateLimit.ts / documentUpload.ts
    ├── chatStream.ts / errors.ts / env.ts / logger.ts / mongodb.ts / validators.ts
    └── __tests__/                 # 13 Vitest suites (49 passing tests incl. evals)
```

---

## Environment Variables

Copy `.env.example` to `.env.local` (never commit `.env.local`):

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string (local or Atlas) |
| `AUTH_SECRET` | Yes | Secret for Auth.js JWT signing (`npx auth secret`) |
| `AUTH_GOOGLE_ID` | Yes | Google OAuth Client ID |
| `AUTH_GOOGLE_SECRET` | Yes | Google OAuth Client Secret |
| `AUTH_URL` | Prod | Deployed origin (e.g. `https://your-app.vercel.app`) |
| `FREEAI_API_KEY` | Yes | OpenAI-compatible API key |
| `FREEAI_BASE_URL` | Yes | API base URL (e.g. `https://www.freeai.com/api/v1`) |
| `FREEAI_MODEL` | No | Default model ID (`auto/chat:free`) |
| `ADMIN_EMAIL` | No | Comma-separated email(s) exempt from quotas & doc caps |
| `UPSTASH_REDIS_REST_URL` | Prod | Upstash Redis URL for distributed quotas |
| `UPSTASH_REDIS_REST_TOKEN` | Prod | Upstash Redis token |
| `LANGSMITH_TRACING` | No | Set `true` to enable LangSmith traces |
| `LANGSMITH_API_KEY` | No | LangSmith API key |
| `LANGSMITH_PROJECT` | No | LangSmith project name (`citeflow`) |

---

## Local Development & Verification

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

```bash
npm test                                               # 13 suites / 49 tests
npm run eval                                           # RAG, router & guardrail eval suite
npm run lint                                           # ESLint (0 errors/warnings)
npx next typegen                                       # Generate Next.js route types
npx tsc --noEmit --noUnusedLocals --noUnusedParameters # Strict TS + unused checks
npm run build                                          # Production build check
```

---

## Deployment Checklist (Vercel)
1. Provision **MongoDB Atlas** cluster (allow Vercel IP access or `0.0.0.0/0`).
2. Add Google OAuth redirect URI: `https://<your-domain>/api/auth/callback/google`.
3. Create an **Upstash Redis** database and copy `UPSTASH_REDIS_REST_URL` / `TOKEN`.
4. Add all required environment variables (plus optional `ADMIN_EMAIL` & `LANGSMITH_*`) in Vercel project settings.
5. Deploy — `/api/health` confirms the app and DB connection are healthy.

---

## License

**Proprietary — All Rights Reserved.** This repository is publicly visible strictly for portfolio review and hiring evaluation. Copying, modifying, redistributing, or deploying without written permission is prohibited. See [LICENSE](LICENSE) for full terms.

## Author

**Sudhanshu Shukla** — [GitHub](https://github.com/ersudhanshushukla) · [LinkedIn](https://www.linkedin.com/in/ersudhanshushukla) · [Portfolio](https://sudhanshushukla.vercel.app) · `er.sudhanshushukla@gmail.com`
