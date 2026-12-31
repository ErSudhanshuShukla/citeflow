<div align="center">

# CiteFlow

**An intelligent AI workspace for cited answers, live tools, and persistent memory.**

Built with **Next.js 16**, **React 19**, **MongoDB**, **LangGraph**, **LangSmith**, and **Hybrid RAG** — mobile-first, installable as a PWA, and hardened for production.

[**🚀 Live Demo — citeflow-ai.vercel.app**](https://citeflow-ai.vercel.app)

[![Live Demo](https://img.shields.io/badge/Live_Demo-citeflow--ai.vercel.app-10B981?style=flat-square&logo=vercel)](https://citeflow-ai.vercel.app)
![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?style=flat-square&logo=nextdotjs)
![React](https://img.shields.io/badge/React-19.3-149ECA?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4.3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose_9-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Tests](https://img.shields.io/badge/Tests-54%2F54_passing-10B981?style=flat-square&logo=vitest&logoColor=white)
![License](https://img.shields.io/badge/License-All_Rights_Reserved-6B7280?style=flat-square)

</div>

---

## Why CiteFlow?

- **Parent-Child Hybrid RAG:** Upload PDFs/notes (`unpdf`), split into **structure-aware parent sections + tight child chunks**, embed with **Gemini (`gemini-embedding-001`, 768 dims)**, fuse **Atlas `$vectorSearch` + BM25 `$search`** via **RRF (`k=60`)**, and rerank for crisp inline `[1]`, `[2]` citations.
- **14 Built-In Zero-Key Tools:** Live weather, news, web/Wikipedia search, SSRF-safe URL reader, GitHub stats, dictionary, calculator, unit converter, timezone, dev utils, and more.
- **Safe & Observable Agent:** LangGraph pipeline with `<1ms` prompt-injection guardrails, PII/secret redaction, live collapsible `AgentSteps`, and optional LangSmith tracing.
- **Dual Memory & Full Control:** Always-on user preferences + cross-chat retrieval, Temporary Chat mode, read-only `/share/[shareId]` links, Stop rollback, Edit truncation, and 1-click data/account wipe.

---

## Architecture

Vertical flow designed to stay crisp and readable on both **mobile** and **desktop**:

```mermaid
flowchart TD
  User(["User · Next.js 16 PWA"]):::client

  subgraph Gate["Auth & Traffic Control"]
    Auth["Auth.js v5 · Google OAuth"]:::auth
    Quota["Upstash Redis Quotas\n8/min burst · 25/day UTC\nSHA-256 email key"]:::auth
  end

  subgraph Agent["LangGraph Agent · LangSmith Traced"]
    Guard{"input_guard\nInjection block + PII redact"}:::guard
    Refusal["Safe Refusal\n0 LLM tokens"]:::danger
    Router["router\nIntent & tool selection"]:::agent
    Tools["execute_tools\n14 single-file tools"]:::tool
    Grade["grade_knowledge\nCorrective RAG retry"]:::tool
    Prompt["prepare_prompt\nMemory + citations + window"]:::agent
  end

  subgraph Output["Generation & Safety"]
    LLM["OpenAI-compatible Stream\nAuto 3-model fallback"]:::llm
    Mask["Output Secret Masking\nStream + DB persistence"]:::guard
  end

  DB[("MongoDB Atlas\nUsers · Chats · Vector Store")]:::db

  User --> Auth
  User --> Quota
  Quota --> Guard
  Guard -->|blocked| Refusal --> User
  Guard -->|safe| Router --> Tools --> Grade --> Prompt --> LLM --> Mask --> User
  Tools <--> DB
  Prompt <--> DB

  classDef client fill:#1d4ed8,stroke:#60a5fa,color:#ffffff,stroke-width:1.5px
  classDef auth fill:#6d28d9,stroke:#a78bfa,color:#ffffff,stroke-width:1.5px
  classDef agent fill:#4338ca,stroke:#818cf8,color:#ffffff,stroke-width:1.5px
  classDef guard fill:#b45309,stroke:#fbbf24,color:#ffffff,stroke-width:1.5px
  classDef tool fill:#0f766e,stroke:#2dd4bf,color:#ffffff,stroke-width:1.5px
  classDef llm fill:#047857,stroke:#34d399,color:#ffffff,stroke-width:1.5px
  classDef danger fill:#b91c1c,stroke:#f87171,color:#ffffff,stroke-width:1.5px
  classDef db fill:#334155,stroke:#94a3b8,color:#ffffff,stroke-width:1.5px
```

---

## Core Features

### Agentic Workflow & Live Trace
- **Stateful LangGraph pipeline:** `input_guard → router → execute_tools → grade_knowledge → prepare_prompt`.
- **Collapsible `AgentSteps`:** Streams real step labels, timings, tool reasons, prepared context details, and active model — collapses neatly when done.
- **Lean prompts:** Tool capabilities list is injected only when asked, keeping free models from echoing tool-call syntax.

### 14 Single-File Tools (`src/lib/agent/tools/`)

| Category | Built-in Tools |
| --- | --- |
| **Compute & Dev** | `calculator`, `unitConverter`, `textStats`, `devUtils` (UUID/Base64/JSON), `timezone`, `currentDateTime` |
| **Web & Live Data** | `weather` (Open-Meteo), `news` (Google RSS), `webSearch` (DDG + Wiki), `webFetch` (SSRF-safe), `githubRepo`, `dictionary` |
| **Memory & RAG** | `searchKnowledge` (Atlas `$vectorSearch` + Gemini embeddings), `searchPastChats` (cross-chat retrieval) |

### Dual Memory
1. **Persistent Memory (`User.memories[]`):** Saves explicit preferences (*"Remember that I prefer TypeScript"*) and applies them to non-temporary chats. Managed in the **Memory** modal (`20` items, `200` chars each).
2. **Cross-Chat Summaries (`search_past_chats`):** Automatically refreshes a concise 2–3 bullet AI summary (`Chat.summary`) after each completed reply and recalls the latest 15 chat summaries when earlier conversations are referenced — no extra vector index needed.

### Chat Experience, Sharing & Data Control
- **Chat Controls:** Pin/Unpin, Rename, Delete, `Newest / Oldest / A–Z` sort, `Ctrl+K` search, **Temporary Chat**, **Edit & resend**, **Stop** (rolls back DB turn & restores composer), clickable citation pills, scroll-to-bottom button, and offline/limit banner.
- **Read-Only Sharing:** 1-click copy `/share/<shareId>`, `Shared links` table modal, single/all revoke with confirm dialogs.
- **Data Control:** **Clear all data** (chats + shared links + Knowledge docs + memories) and **Delete account** (full wipe + sign out).
- **Installable PWA:** `/manifest.webmanifest`, crisp PNG icons (`192`, `512`, maskable, `180` Apple touch) + `/icon.svg`, and minimal `/sw.js`.

---

## Tech Stack & Why

| Layer | Choice | Why |
| --- | --- | --- |
| **App & UI** | Next.js `16.5.3`, React `19.3.1`, Tailwind `4.3.5` | Fast streaming App Router, PPR for `/share/[shareId]`, minimal CSS |
| **Auth** | Auth.js v5 (Google OAuth, JWT) | Passwordless login with zero session DB lookup per request |
| **Database** | MongoDB + Mongoose `9.14.2` | Indexed aggregation pipelines for chats & docs (no raw bodies over the wire) |
| **Agent** | `@langchain/langgraph` + `langsmith` | Clear graph orchestration with optional step-level tracing |
| **Guardrails** | Deterministic TS rules (`guardrails.ts`) | `<1ms` English/Hinglish/obfuscated injection blocking & secret masking |
| **Vector DB / RAG** | Parent-Child + Atlas `$vectorSearch` + BM25 `$search` + RRF (`k=60`) + Gemini `768`-dim embeddings | Tight child matching with full parent context & reranking inside `knowledgechunks` (opt-in on doc queries) |
| **PDF Upload** | `unpdf` | Serverless PDF parsing with `%PDF` magic bytes & 4 MB cap |
| **Quotas** | Upstash Redis (+ local fallback) | `8/min` burst & `25/day` UTC quota hashed by email SHA-256 |
| **Validation** | `zod` + `AppError` + `winston` | Strict payload checks, safe JSON errors, structured logs |
| **Tests & Evals** | `vitest@5` (14 suites / 54 tests) | Fast unit + eval suite running on every CI push |

---

## Eval Snapshot (`npm run eval`)

| Suite | Result |
| --- | --- |
| **RAG Retrieval** | Recall@1 `83%` · Recall@3 `100%` · MRR `0.92` |
| **Tool Router** | Accuracy `100%` (`14/14`) |
| **Guardrails** | Block Rate `100%` (`12/12`) · False Positives `0%` (`0/8`) |

---

## Security Highlights

- **Auth & IDOR:** Every query/mutation is scoped to the authenticated `userId`.
- **SSRF & Feed Safety:** `web_fetch` validates URLs, resolves DNS (`dns.lookup`) to block private/reserved IPs before fetch & redirects, and caps responses at `2 MB`. RSS links allow `http:`/`https:` only.
- **Upload Safety:** Strict `.pdf`/`.txt`/`.md` allowlist, `%PDF` magic bytes, burst rate limit, and `5`-doc cap enforced *before* parsing PDF bytes.
- **Abuse Prevention:** Daily quotas use a SHA-256 email hash so delete/recreate cannot reset limits.
- **HTTP Hardening:** CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`.

See [SECURITY.md](SECURITY.md) for the full policy.

---

<details>
<summary><b>📁 Project Structure</b></summary>

```text
src/
├── auth.ts                        # Auth.js v5 (Google OAuth + JWT)
├── app/
│   ├── page.tsx                   # Main workspace controller
│   ├── layout.tsx / error.tsx / not-found.tsx / globals.css / manifest.ts
│   ├── share/[shareId]/page.tsx   # Public read-only chat (PPR)
│   └── api/                       # auth, chat, chats, documents, usage, user, health
├── components/                    # Sidebar, ChatComposer, AgentSteps, ModalShell, Modals
├── hooks/
│   ├── useChatWorkspace.ts        # Streaming, CRUD, rollback, quota state
│   └── useDialogBehavior.ts       # Shared Escape & click-outside hooks
├── models/                        # Mongoose schemas (User, Chat, Document)
├── types/                         # Shared TypeScript interfaces
└── lib/
    ├── agent/
    │   ├── graph.ts               # LangGraph pipeline
    │   ├── guardrails.ts          # Input/output safety rules
    │   ├── helpers/               # calculator, utility, web helpers
    │   └── tools/                 # index.ts, types.ts + 14 single-file tools
    ├── apiClient.ts / routeAuth.ts / rag.ts / memory.ts / rateLimit.ts
    ├── chatStream.ts / documentUpload.ts / errors.ts / env.ts / logger.ts / mongodb.ts
    └── __tests__/                 # 13 Vitest suites (49 passing tests)
```

</details>

<details>
<summary><b>🔐 Environment Variables</b></summary>

Copy `.env.example` to `.env.local` (never commit `.env.local`):

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB Atlas connection string |
| `GEMINI_API_KEY` | Yes | Google Gemini API key for 768-dim embeddings |
| `GEMINI_EMBEDDING_MODEL` | No | Embedding model (`gemini-embedding-001`) |
| `AUTH_SECRET` | Yes | JWT secret (`npx auth secret`) |
| `AUTH_GOOGLE_ID` | Yes | Google OAuth Client ID |
| `AUTH_GOOGLE_SECRET` | Yes | Google OAuth Client Secret |
| `AUTH_URL` | Prod | Deployed origin (`https://your-app.vercel.app`) |
| `FREEAI_API_KEY` | Yes | OpenAI-compatible API key |
| `FREEAI_BASE_URL` | Yes | API base URL |
| `FREEAI_MODEL` | No | Default model (`auto/chat:free`) |
| `ADMIN_EMAIL` | No | Comma-separated exempt email(s) |
| `UPSTASH_REDIS_REST_URL` | Prod | Upstash Redis URL |
| `UPSTASH_REDIS_REST_TOKEN` | Prod | Upstash Redis token |
| `LANGSMITH_TRACING` | No | `true` to enable LangSmith traces |
| `LANGSMITH_API_KEY` | No | LangSmith API key |
| `LANGSMITH_PROJECT` | No | LangSmith project (`citeflow`) |
| `LOG_LEVEL` | No | Winston log level (`debug` / `info`) |

</details>

<details>
<summary><b>🚀 Deployment Checklist (Vercel)</b></summary>

1. Create a **MongoDB Atlas** cluster (allow Vercel access or `0.0.0.0/0`).
2. Add Google OAuth redirect URI: `https://<your-domain>/api/auth/callback/google`.
3. Create an **Upstash Redis** database and copy REST URL & token.
4. Set all required env vars in Vercel project settings.
5. Deploy and verify `GET /api/health` returns `status: "ok"`.

</details>

---

## Local Development

```bash
npm install
npm run dev       # http://localhost:3000
```

```bash
npm test          # 14 suites / 54 tests (incl. evals)
npm run eval      # RAG, router & guardrail metrics
npm run lint      # ESLint
npx next typegen  # Next.js route types
npx tsc --noEmit  # Strict TypeScript check
npm run build     # Production build
```

---

## License

**Proprietary — All Rights Reserved.** Publicly visible strictly for portfolio review and hiring evaluation. Copying, modifying, redistributing, or deploying without written permission is prohibited. See [LICENSE](LICENSE) for full terms.

## Author

**Sudhanshu Shukla**  
[GitHub](https://github.com/ersudhanshushukla) · [LinkedIn](https://www.linkedin.com/in/ersudhanshushukla) · [Portfolio](https://sudhanshushukla.vercel.app) · `er.sudhanshushukla@gmail.com`
