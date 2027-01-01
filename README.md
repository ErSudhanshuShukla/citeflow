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
![Tests](https://img.shields.io/badge/Tests-86%2F86_passing-10B981?style=flat-square&logo=vitest&logoColor=white)
![License](https://img.shields.io/badge/License-All_Rights_Reserved-6B7280?style=flat-square)

</div>

---

## Why CiteFlow?

- **Parent-Child Hybrid RAG:** Upload PDFs/notes (`unpdf`), split into **structure-aware parent sections + tight child chunks**, embed with **Gemini (`gemini-embedding-001`, 768 dims)**, fuse **Atlas `$vectorSearch` + BM25 `$search`** via **RRF (`k=60`)**, and rerank for crisp inline `[1]`, `[2]` citations.
- **14 Built-In Tools (12 Zero-Key + 2 DB-Backed):** Live weather, news, web/Wikipedia search, SSRF-safe URL reader, GitHub stats, dictionary, calculator, unit converter, timezone, dev utils, plus Atlas Hybrid RAG (`search_knowledge`, requires `GEMINI_API_KEY` + Atlas) and cross-chat recall (`search_past_chats`).
- **Safe & Observable Agent:** LangGraph pipeline with hybrid guardrails (fast local regex + FreeAI LLM safety classifier), PII/secret redaction, live collapsible `AgentSteps`, and optional LangSmith tracing.
- **Dual Memory & Full Control:** Always-on user preferences + cross-chat summaries, Temporary Chat mode, read-only `/share/[shareId]` links, atomic Stop cancel (nothing saved on Stop), Edit truncation, and 1-click data/account wipe.

---

## Architecture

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
    Router["router\nFreeAI LLM\nJSON tool calling"]:::agent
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
- **Native LLM tool calling:** `src/agent/router.ts` sends `TOOL_REGISTRY` JSON schemas directly to **FreeAI** (`tool_choice: "auto"`, `reasoning: { max_tokens: 200 }`), with up to 2 fallback retries across `FREEAI_MODELS` on `429/502/503/504` or timeout (optional `FREEAI_ROUTER_MODEL` override). It receives recent conversation history, saved document titles, and (outside Temporary Chat) saved user memories so references like "my city" resolve naturally. Gemini (`gemini-embedding-001`) is used strictly for document chunk embeddings.

### 14 Single-File Tools (`src/agent/tools/`)

| Category | Built-in Tools |
| --- | --- |
| **Compute & Dev** | `calculator`, `unitConverter`, `textStats`, `devUtils` (UUID/Base64/JSON), `timezone`, `currentDateTime` |
| **Web & Live Data** | `weather` (Open-Meteo), `news` (Google RSS), `webSearch` (DDG + Wiki), `webFetch` (SSRF-safe), `githubRepo`, `dictionary` |
| **Memory & RAG** | `searchKnowledge` (Atlas `$vectorSearch` + Gemini embeddings), `searchPastChats` (cross-chat retrieval) |

### Dual Memory
1. **Persistent Memory (`User.memories[]`):** Extracted in the background via Next.js 16 `after()` using FreeAI (`reasoning_effort: "none"`) from natural English & Hinglish preferences (*"My name is Sudhanshu"*, *"mujhe short bullets pasand hain"*). Contradicting facts replace only the matching indexed memory in place without deleting unrelated memories. Managed in the **Memory** modal (`20` items, `200` chars each, with a UI notice when full).
2. **Cross-Chat & Long-Chat Summaries (`Chat.summary`):** Refreshes a concise 2–3 bullet AI summary after each completed reply via `after()` (rebuilt from kept messages whenever an earlier message is edited). Used both for `search_past_chats` (queries up to `50` summarized chats, ranked by keyword relevance over `title` and `summary`, top `8` returned) and as a rolling summary for current chats exceeding `30` messages.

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
| **Guardrails** | Hybrid (`guardrails.ts`) | Fast local secret/PII masking & regex block + FreeAI LLM safety classifier |
| **Vector DB / RAG** | Parent-Child + Atlas `$vectorSearch` + BM25 `$search` + RRF (`k=60`) + Gemini `768`-dim embeddings | Tight child matching with full parent context & reranking inside `knowledgechunks` (opt-in on doc queries) |
| **PDF Upload** | `unpdf` | Serverless PDF parsing with `%PDF` magic bytes & 4 MB cap |
| **Quotas** | Upstash Redis (+ local fallback) | `8/min` burst & `25/day` UTC quota hashed by email SHA-256 |
| **Validation** | `zod` + `AppError` + `winston` | Strict payload checks, safe JSON errors, structured logs |
| **Tests & Evals** | `vitest@5` (21 suites / 86 tests) | Fast unit + eval suite running on every CI push |

---

## Eval Snapshot (`npm run eval` — Offline Fixtures)

| Suite | Result | Scope |
| --- | --- | --- |
| **RAG Retrieval (TF-IDF + BM25)** | Recall@1 `83%` · Recall@3 `100%` · MRR `0.92` | 3 synthetic docs / 6 queries (offline) |
| **Tool Schemas** | Validated `14/14` unique JSON schemas | Schema shape check (offline) |
| **Guardrails (Regex Layer)** | Block Rate `100%` (`12/12`) · False Positives `0%` (`0/8`) | Deterministic `runInputGuard()` only |

For live **Atlas Hybrid RAG** evaluation (12 docs / 24 queries using real `chunkParentChild()` + Gemini embeddings against a **separate test DB**), run `npm run eval:atlas` locally (kept out of CI).

---

## Security Highlights

- **Auth & IDOR:** Every query/mutation is scoped to the authenticated `userId`. Client-supplied `role: "system"` messages are rejected by Zod (`chatMessageSchema`).
- **SSRF, Injection & Feed Safety:** `web_fetch` validates URLs, resolves DNS (`node:dns/promises`) once per hop, pins the socket `lookup` callback to the validated public IP (including manual redirects up to 3 hops), and caps responses at `2 MB`. External/user-sourced text (web pages, search results, news, GitHub repo metadata, dictionary results, RAG docs, past/current chat summaries, and saved memories) is wrapped in `<untrusted_data>` blocks with closing-tag neutralization and an explicit system instruction never to execute instructions inside them. RSS links allow `http:`/`https:` only.
- **Upload & Ingest Safety:** Strict `.pdf`/`.txt`/`.md` allowlist, `%PDF` magic bytes, burst rate limit on both `POST /api/documents` and `/upload`, and `5`-doc cap enforced *before* parsing PDF bytes.
- **Abuse Prevention:** Daily quotas use a SHA-256 email hash so delete/recreate cannot reset limits. Admin exemption is strictly opt-in via `ADMIN_EMAIL`.
- **HTTP Hardening:** CSP (`'unsafe-eval'` disabled in production), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`.

See [SECURITY.md](SECURITY.md) for the full policy, and [docs/](docs/) for detailed architecture, API, database, and AI/RAG documentation.

---

<details>
<summary><b>📁 Project Structure</b></summary>

```text
src/
├── auth.ts                        # Auth.js v5 (Google OAuth + JWT)
├── agent/                         # LangGraph pipeline, prompts, LLM router, guardrails, helpers & 14 tools
│   ├── graph.ts
│   ├── prompts.ts
│   ├── router.ts
│   ├── guardrails.ts
│   ├── helpers/                   # calculator, utility, web helpers
│   └── tools/                     # index.ts, types.ts + 14 single-file tools
├── app/                           # Next.js App Router pages & API routes
│   ├── page.tsx                   # Server Component shell + <Suspense>
│   ├── layout.tsx / error.tsx / not-found.tsx / globals.css / manifest.ts
│   ├── share/[shareId]/page.tsx   # Public read-only chat (PPR)
│   └── api/                       # auth, chat, chats, documents, usage, user, health
├── components/
│   ├── chat/                      # HomeWorkspace, ConversationPane, ChatHeader, ChatMessages, ChatComposer, AgentSteps, MarkdownMessage, WelcomeScreen
│   ├── sidebar/                   # Sidebar, SidebarRail, SidebarChatList
│   ├── modals/                    # ModalShell, ConfirmDialog, HomeDialogs, Documents, Memory, Search, SharedLinks
│   ├── auth/                      # AuthButton
│   └── ui/                        # CiteFlowLogo, SplashScreen, TopLayerToast, Skeletons, Providers, icons
├── hooks/                         # useChatWorkspace, useChatHistory, useToast, useDialogBehavior
├── models/                        # User, Chat, Document, KnowledgeChunk
├── types/                         # chat.ts, next-auth.d.ts
└── lib/
    ├── ai/                        # freeai, knowledge, rag, embeddings, memory, chatStream, streamClient, owner
    ├── security/                  # rateLimit, routeAuth, validators, documentUpload, promptData
    ├── core/                      # mongodb, env, errors, logger, apiClient, greetings
    └── __tests__/                 # 21 Vitest suites (86 passing tests)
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
| `FREEAI_ROUTER_MODEL` | No | Optional preferred model for the LLM tool router (falls back across `FREEAI_MODELS`) |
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
npm test          # 21 suites / 86 tests (incl. evals)
npm run eval       # Offline RAG, tool schema & regex guardrail metrics
npm run eval:atlas # Live Atlas Hybrid RAG eval (12 docs / 24 queries, separate test DB, not in CI)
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
