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
3. `parseOrThrow(chatRequestSchema, body)` validates payload (rejects client-supplied `role: "system"`, up to `500` messages, `replaceFromIndex` up to `499`).
4. `consumeDailyQuota()` increments UTC daily counter (`25/day`) hashed by SHA-256 of email (logs a warning in production if Upstash env vars are missing).
5. `runCiteFlowAgent()` executes the LangGraph pipeline (loads Knowledge doc titles and saved memories once in `router` outside Temporary Chat, passes them to both `router` and `prepare_prompt`, uses the latest `30` messages + rolling `Chat.summary` for longer chats) and emits live `AgentStep` NDJSON events.
6. `freeAiChatStreamWithFallback()` streams tokens with auto-fallback on `429/502/503/504`.
7. `sanitizeOutputText()` masks accidental secret leaks during streaming and before persistence.
8. Only on clean completion (`!isAborted()`), `persistCompletedTurn()` atomically writes **both** the user prompt and assistant reply in one MongoDB write (skipped in Temporary Chat mode; truncates from `replaceFromIndex` and clears stale `summary` on Edit & resend; auto-titles at 32 chars word-boundary). Stopped/aborted generations leave **zero** DB trace.
9. After saving, `refreshChatSummary()` (rebuilding from kept messages up to the last `24` turns on edits) and `refreshUserMemories()` (add/replace-only contradicting facts) are scheduled via Next.js 16 **`after()`** (0ms stream latency), and the server emits `{ type: "meta", chatId }`.

## Module Boundaries

- `src/app/` — App Router pages (`page.tsx` Server Component, `/share/[shareId]` PPR, `error.tsx`, `not-found.tsx`, `manifest.ts`, `robots.ts`, `sitemap.ts`) and 13 Route Handlers under `src/app/api/`.
- `src/agent/` — LangGraph state graph (`graph.ts`), shared prompt constants & query refiner (`prompts.ts`), FreeAI LLM tool router (`router.ts`), hybrid guardrails (`guardrails.ts`), helper utilities (`helpers/`), and 14 single-file tools (`tools/`).
- `src/components/` — Organized by domain: `chat/` (including `HomeWorkspace.tsx` and extracted `ConversationPane.tsx`), `sidebar/`, `modals/` (native HTML `<dialog>`), `auth/`, and `ui/` (including `TopLayerToast.tsx`).
- `src/lib/` — `ai/` (`freeai`, `knowledge`, `rag`, `embeddings`, `memory`, `chatStream`, `streamClient`, `owner`), `security/` (`rateLimit`, `routeAuth`, `validators`, `documentUpload`, `promptData`), `core/` (`mongodb`, `env`, `errors`, `logger`, `apiClient`, `greetings`), and `__tests__/`.
- `src/models/` — Mongoose 9 models (`User`, `Chat`, `Document`, `KnowledgeChunk`).
- `src/hooks/` — `useChatWorkspace.ts` (active streaming & selection), `useChatHistory.ts` (chat list, quota & CRUD), `useToast.ts`, and `useDialogBehavior.ts`.
