# CiteFlow Database Schema & Indexes

CiteFlow uses **MongoDB Atlas** with **Mongoose 9.14.2** (`src/lib/core/mongodb.ts` caches the connection on `globalThis`).

## Entity Relationship Diagram

```mermaid
erDiagram
  USER ||--o{ CHAT : owns
  USER ||--o{ KNOWLEDGE_DOC : owns
  USER ||--o{ KNOWLEDGE_CHUNK : owns
  KNOWLEDGE_DOC ||--o{ KNOWLEDGE_CHUNK : contains

  USER {
    ObjectId _id
    string name
    string email UK
    string image
    object preferences
    array memories
  }

  CHAT {
    ObjectId _id
    ObjectId userId FK
    string title
    string model
    array messages
    string summary
    boolean isPinned
    boolean isShared
    string shareId UK
  }

  KNOWLEDGE_DOC {
    ObjectId _id
    ObjectId userId FK
    string title
    number charCount
    number chunkCount
  }

  KNOWLEDGE_CHUNK {
    ObjectId _id
    ObjectId userId FK
    ObjectId docId FK
    string docTitle
    number chunkIndex
    number parentIndex
    string text
    string parentText
    number_array embedding
  }
```

## Collections & Indexes

### `users` (`src/models/User.ts`)
- Unique index on `email` (lowercase).
- Embedded `preferences.desktopSidebarOpen` (default `true`).
- Embedded `memories[]` (`{ id, content, createdAt }`, max 20 items / 200 chars).

### `chats` (`src/models/Chat.ts`)
- `{ userId: 1, isPinned: -1, updatedAt: -1 }` — powers `GET /api/chats` aggregation pipeline.
- `{ shareId: 1 }` (**partial unique**, `{ isShared: true, shareId: { $type: "string" } }`) — fast public `/share/[shareId]` lookup without indexing unshared chats.
- `{ userId: 1, updatedAt: -1 }` — powers `search_past_chats` (fetches up to `50` summarized chats before ranking by query relevance over `title` and `summary`, returning top `8`).

### `knowledgedocs` (`src/models/Document.ts`)
- Index: `{ userId: 1, updatedAt: -1 }`.
- Lightweight metadata only (`title`, `charCount`, `chunkCount`, timestamps). No raw text or vectors stored here.

### `knowledgechunks` (`src/models/KnowledgeChunk.ts`)
- Standard index: `{ userId: 1, docId: 1 }` for fast per-document cleanup.
- **Atlas Vector Search Index (`knowledge_vector_index`):**
  - Field `embedding`: `768` dimensions, `cosine` similarity.
  - Filter field `userId`: ensures strict tenant isolation during `$vectorSearch`.
- **Atlas Search Index (`knowledge_text_index` — BM25 leg, live in `citeflow.knowledgechunks`):**
  - Fields: `userId` (`objectId`), `text` (`string`), `docTitle` (`string`).
  - If unavailable on another cluster, retrieval logs a warning and continues with vector search results.
