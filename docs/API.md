# CiteFlow API Reference

All API routes are implemented as Next.js App Router Route Handlers under `src/app/api/`. Except for `/api/health` and `/api/auth/[...nextauth]`, every endpoint requires a valid Auth.js JWT session (`requireUser()`). Errors use a consistent `{ error, code }` JSON shape via `handleApiError()`.

## Authentication & System

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET`/`POST` | `/api/auth/[...nextauth]` | Public | Auth.js v5 Google OAuth handlers. |
| `GET` | `/api/health` | Public | MongoDB readiness check (`200 { status: "ok", mongodb: "connected" }` or `503`). |
| `GET` | `/api/usage` | Required | Returns `{ unlimited, used, limit, remaining, resetInSeconds, maxDocuments }`. |

## Chat & Streaming

| Method | Endpoint | Auth | Body / Query | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/api/chat` | Required | `{ messages, model?, chatId?, temporary?, replaceFromIndex? }` | Runs LangGraph agent and streams `application/x-ndjson` events (`meta`, `step`, `token`, `error`). Accepts `1–500` messages (latest `30` sent to the LLM as sliding window) and `replaceFromIndex` in `0–499`. Rejects `role: "system"`. Charged against burst (`8/min`) and daily (`25/day`) quotas. |
| `GET` | `/api/chats` | Required | — | Indexed aggregation returning up to `50` chat summaries (pinned first, newest updated, no message bodies). |
| `POST` | `/api/chats` | Required | `{ title?, model? }` | Creates a new empty chat (`201`). |
| `DELETE` | `/api/chats` | Required | `?includeDocs=true` (optional) | Deletes all chats; when `includeDocs=true`, also wipes `KnowledgeDoc`, `KnowledgeChunk`, and `User.memories`. |
| `GET` | `/api/chats/[id]` | Required | — | Returns full chat with messages (scoped by `userId`). |
| `PATCH` | `/api/chats/[id]` | Required | `{ title?, isPinned? }` | Renames or pins/unpins a chat. |
| `DELETE` | `/api/chats/[id]` | Required | — | Deletes a single chat. |
| `POST` | `/api/chats/[id]/share` | Required | — | Enables public read-only sharing and returns `{ shareId, shareUrl }`. Preserves `updatedAt`. |
| `DELETE` | `/api/chats/[id]/share` | Required | — | Revokes public share link immediately (`timestamps: false`). |

## Knowledge Base (RAG)

| Method | Endpoint | Auth | Body / Query | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/documents` | Required | — | Returns up to `30` document metadata entries (no vectors over the wire). |
| `POST` | `/api/documents` | Required | `{ title, content }` (`20–100k` chars) | Rate-limited (`assertRateLimit`), enforces `5`-doc cap (race-safe under concurrent uploads), chunks, embeds via Gemini, stores in `KnowledgeChunk` with full doc+chunk rollback on failure (`201`). |
| `POST` | `/api/documents/upload` | Required | `multipart/form-data` (`file`, optional `title`) | Rate-limited, `.pdf`/`.txt`/`.md`, `4 MB` max, `%PDF` magic-byte check, extracts text via `unpdf`, caps at `100,000` chars and returns `{ document, truncated, pageCount? }` (the UI notifies the user when `truncated` is `true`), enforces race-safe `5`-doc cap, chunks & embeds (`201`). |
| `DELETE` | `/api/documents` | Required | `?all=true` | Deletes all owned `KnowledgeDoc` and `KnowledgeChunk` records. |
| `DELETE` | `/api/documents/[id]` | Required | — | Deletes vectors first (`KnowledgeChunk.deleteMany`), then `KnowledgeDoc.deleteOne`. |

## User Account, Memory & Preferences

| Method | Endpoint | Auth | Body / Query | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/user/memory` | Required | — | Returns `{ memories, limit: 20 }`. |
| `POST` | `/api/user/memory` | Required | `{ content }` (`3–200` chars) | Saves a persistent memory item (deduplicated, capped at `20`). |
| `DELETE` | `/api/user/memory` | Required | `?id=<memoryId>` or `?all=true` | Deletes one memory or clears all memories (`404` if user missing). |
| `GET` | `/api/user/preferences` | Required | — | Returns `{ preferences: { desktopSidebarOpen } }`. |
| `PATCH` | `/api/user/preferences` | Required | `{ desktopSidebarOpen: boolean }` | Updates persisted desktop sidebar state. |
| `DELETE` | `/api/user/account` | Required | — | Permanently deletes user profile, all chats, documents, and vector chunks. |

## Standard Error Codes

- `400 BAD_REQUEST` — Zod validation error, invalid ObjectId, empty/unsupported upload, or cap reached.
- `401 UNAUTHORIZED` — Missing or invalid Auth.js session.
- `404 NOT_FOUND` — Resource not found or owned by another user.
- `429 RATE_LIMITED` — Burst or daily quota exceeded (includes `Retry-After` header).
- `502 UPSTREAM_ERROR` — FreeAI or Gemini API error.
- `500 INTERNAL_ERROR` — Unhandled server error (safe generic message, logged via Winston).
