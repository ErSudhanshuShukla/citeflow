# CiteFlow Architecture

CiteFlow is a modular **Next.js 16.5.3** (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`) AI workspace with **React 19.3.1**, **Auth.js v5**, **MongoDB Atlas + Mongoose 9.14.2**, **Upstash Redis**, **LangGraph 1.8.2**, **LangSmith**, and a unified **FreeAI + Gemini Embeddings** AI layer.

## High-Level System Flow

```mermaid
flowchart TD
  Client["Browser / Installable PWA"] --> Root["src/app/page.tsx\nServer Component + Suspense"]
  Root --> Workspace["HomeWorkspace.tsx\nClient Workspace"]
  Client --> Share["/share/[shareId]\nServer Component (PPR, noindex)"]

  Workspace --> API["Next.js Route Handlers\n/api/*"]
  API --> Auth["Auth.js v5 (Google OAuth, JWT)\nrequireUser()"]
  API --> Quota["Upstash Redis Quotas\n8/min burst · 25/day UTC"]
  API --> Graph["LangGraph Agent\nsrc/agent/graph.ts"]
  Graph --> FreeAI["FreeAI Client\nsrc/lib/ai/freeai.ts"]
  Graph --> Gemini["Gemini Embeddings\nsrc/lib/ai/embeddings.ts"]
  API --> Mongo[("MongoDB Atlas\nUsers · Chats · Docs · KnowledgeChunks")]
```

## Authentication Flow

```mermaid
sequenceDiagram
  participant U as User
  participant B as Browser
  participant A as Auth.js v5 (/api/auth/*)
  participant G as Google OAuth
  participant DB as MongoDB (User)

  U->>B: Click "Continue with Google"
  B->>A: OAuth sign-in
  A->>G: Redirect to Google
  G-->>A: Callback with profile & email
  A->>DB: Upsert User (name, email, image)
  A->>DB: Fetch _id & image
  A-->>B: Signed JWT session cookie (userId + picture)
  B->>A: Subsequent /api/* requests include cookie
```

## Request Lifecycle (`POST /api/chat`)

1. `requireUser()` validates the JWT session.
2. `assertRateLimit()` checks burst limit (`8/min`) unless `ADMIN_EMAIL` matches.
3. `parseOrThrow(chatRequestSchema, body)` validates payload (rejects client-supplied `role: "system"`).
4. `consumeDailyQuota()` increments UTC daily counter (`25/day`) hashed by SHA-256 of email.
5. `resolveOrCreateChat()` persists the user turn (skipped in Temporary Chat mode; truncates from `replaceFromIndex` on Edit & resend).
6. `runCiteFlowAgent()` executes the LangGraph pipeline and emits live `AgentStep` NDJSON events.
7. `freeAiChatStreamWithFallback()` streams tokens with auto-fallback on `429/502/503/504`.
8. `sanitizeOutputText()` masks accidental secret leaks during streaming and before persistence.
9. On Stop/abort before persistence completes, `rollbackAbortedTurn()` reverts the pending DB turn.
10. After saving the assistant reply, `refreshChatSummary()` and `refreshUserMemories()` run in the background (0ms stream latency).

## Module Boundaries

- `src/app/` — App Router pages (`page.tsx` Server Component, `/share/[shareId]` PPR, `error.tsx`, `not-found.tsx`, `manifest.ts`, `robots.ts`, `sitemap.ts`) and 13 Route Handlers under `src/app/api/`.
- `src/agent/` — LangGraph state graph, FreeAI LLM tool router, hybrid guardrails, helper utilities, and 14 single-file tools.
- `src/components/` — Organized by domain: `chat/`, `sidebar/`, `modals/` (native HTML `<dialog>`), `auth/`, and `ui/`.
- `src/lib/` — `ai/` (`freeai`, `knowledge`, `rag`, `embeddings`, `memory`, `chatStream`, `owner`), `security/` (`rateLimit`, `routeAuth`, `validators`, `documentUpload`), `core/` (`mongodb`, `env`, `errors`, `logger`, `apiClient`, `greetings`), and `__tests__/`.
- `src/models/` — Mongoose 9 models (`User`, `Chat`, `Document`, `KnowledgeChunk`).
- `src/hooks/` — `useChatWorkspace.ts` and `useDialogBehavior.ts`.
