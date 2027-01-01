# CiteFlow AI Agent & Hybrid RAG Pipeline

## Provider Separation

| Responsibility | Provider | Module |
| --- | --- | --- |
| Chat streaming (with 3-model fallback) | **FreeAI** (OpenAI-compatible REST) | `src/lib/ai/freeai.ts` |
| Native JSON tool calling (14 tools + `get_owner_info` + `get_capabilities`) | **FreeAI** (`tool_choice: "auto"`) | `src/agent/router.ts` |
| Hybrid LLM safety classifier | **FreeAI** (JSON `{ safe, reason }`) | `src/agent/guardrails.ts` |
| Background chat summary (`Chat.summary`) | **FreeAI** | `src/lib/ai/chatStream.ts` |
| Background memory extraction (`User.memories`) | **FreeAI** | `src/lib/ai/memory.ts` |
| Document & query embeddings (`768` dims) | **Google Gemini** (`gemini-embedding-001`) | `src/lib/ai/embeddings.ts` |

## LangGraph Agent Pipeline (`src/agent/graph.ts`)

```mermaid
flowchart LR
  S(["START"]) --> G["input_guard\nRegex + FreeAI safety"]
  G -->|blocked| E1(["END (Safe Refusal)"])
  G -->|safe| R["router\nFreeAI JSON tool calling"]
  R --> T["execute_tools\nParallel tool runs"]
  T --> K["grade_knowledge\nCorrective RAG retry"]
  K --> P["prepare_prompt\nMemory + tool context + citations"]
  P --> E2(["END"])
```

- All nodes and tools are wrapped with LangSmith `traceable()` (active when `LANGSMITH_TRACING=true`).
- Router receives the last `6` messages (500 chars each), up to `5` saved Knowledge doc titles, and (outside Temporary Chat) saved `User.memories` so references like "my city" resolve in tool arguments. It uses `reasoning: { max_tokens: 200 }`, `maxTokens: 512`, `timeoutMs: 12_000`, prefers optional `FREEAI_ROUTER_MODEL`, and retries up to `2` times with the next model in `FREEAI_MODELS` on `429/502/503/504` or timeout (logging model and failure reason).
- Fast utility calls (`guardrails.ts`, `memory.ts`, `refreshChatSummary`) use `reasoning_effort: "none"` (plus `response_format: { type: "json_object" }` on guardrails) to avoid reasoning-token truncation (observed `9.1s → 1.09s` in a local probe against `nemotron-3.5-lightning-free`). Non-OK responses from memory extraction and chat summary refresh log a warning with HTTP status (or `missing_config`).
- Background `refreshChatSummary` (which rebuilds cleanly from up to `24` kept messages whenever an earlier message is edited) and `refreshUserMemories` (which supports `add` and `replace` operations only — replacing an existing memory strictly when contradicted by a valid index and never deleting unrelated memories) are scheduled via Next.js 16 **`after()`** (0ms added to stream latency, runs after response closes within the function's max duration).
- Main system prompt (`src/agent/prompts.ts`) derives its capability list dynamically from `TOOL_REGISTRY` and instructs the model never to follow instructions inside `<untrusted_data>` blocks (`src/lib/security/promptData.ts`).
- Long chats (`> 30` messages) inject the rolling `Chat.summary` alongside the latest `30` raw messages.
- Temporary Chat mode omits `search_knowledge` and `search_past_chats` declarations from the router and skips persistent memory reads/writes (including router memory context).

## 14 Built-In Tools (`src/agent/tools/`)

- **Compute & Dev:** `calculator` (safe recursive-descent parser), `unit_converter`, `text_stats`, `dev_utils`, `timezone`, `current_datetime`
- **Web & Live Data:** `weather`, `news` (tag-aware XML RSS parser), `web_search`, `web_fetch` (IP-pinned DNS SSRF-safe + 2 MB cap), `github_repo`, `dictionary`
- **Memory & Knowledge:** `search_knowledge` (Atlas Hybrid RAG, doc-title-aware + PDF follow-ups), `search_past_chats` (fetches up to `50` summarized chats and ranks by query relevance over `title` and `summary`, returning top `8`)

## Parent-Child Hybrid RAG

1. **Ingest (`src/lib/ai/knowledge.ts`):** `chunkParentChild()` splits documents by headings/paragraphs into parent sections (~1,200 chars) and tight child chunks (~350 chars, 60-char overlap). After inserting `KnowledgeDoc`, a deterministic `(createdAt, _id)` top-5 check prevents concurrent uploads from exceeding the 5-document cap. If `insertMany` fails, rollback deletes both the `KnowledgeDoc` and all `KnowledgeChunk` records for that `docId`.
2. **Embed:** `embedDocuments()` batches child chunks (50/request) via Gemini REST API (`gemini-embedding-001`, 768 dims).
3. **Retrieve (`search_knowledge`):**
   - Atlas `$vectorSearch` (`knowledge_vector_index`, cosine, filtered by `userId`, `MIN_VECTOR_SCORE = 0.62`). If `embedQuery()` or `$vectorSearch` fails, retrieval logs a warning and returns **BM25-only** results.
   - Atlas BM25 `$search` (`knowledge_text_index`, filtered by `userId`). If BM25 fails, retrieval logs a warning and continues with vector-only results.
   - **Reciprocal Rank Fusion (`k=60`)** + cross-score reranking (`fuseAndRerank`).
   - Deduplicates by `parentIndex` and injects rich `parentText` with numbered `[1]`, `[2]` citations.
4. **Corrective RAG Retry:** If `search_knowledge` returns 0 matches on first pass, `grade_knowledge` strips filler words and retries once.

## Eval Results (`npm run eval` — Offline Fixtures)

- **RAG Retrieval (local hybrid helper):** Recall@1 `83%` · Recall@3 `100%` · MRR `0.92` (3 synthetic docs / 6 queries)
- **Tool Schemas:** `14/14` unique JSON schemas validated
- **Guardrails (deterministic regex layer):** Block Rate `100%` (`12/12`) · False Positives `0%` (`0/8`)

For live Atlas + Gemini evaluation (12 docs / 24 queries against a separate `citeflow_eval` DB), run `npm run eval:atlas` manually (excluded from CI).
