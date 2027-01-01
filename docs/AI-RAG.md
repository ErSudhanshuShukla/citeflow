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
- Router receives the last `6` messages (500 chars each) + up to `5` saved Knowledge doc titles, using `reasoning: { max_tokens: 200 }`, `maxTokens: 512`, `timeoutMs: 12_000` so multi-turn follow-ups (weather & PDF) resolve reliably and quickly.
- Fast utility calls (`guardrails.ts`, `memory.ts`, `refreshChatSummary`) use `reasoning_effort: "none"` (plus `response_format: { type: "json_object" }` on guardrails) to avoid reasoning-token truncation (observed `9.1s → 1.09s` in a local probe against `nemotron-3.5-lightning-free`).
- Background `refreshChatSummary` and `refreshUserMemories` are scheduled via Next.js 16 **`after()`** (0ms added to stream latency, runs after response closes within the function's max duration).
- Main system prompt derives its capability list dynamically from `TOOL_REGISTRY` (single source of truth).
- Long chats (`> 30` messages) inject the rolling `Chat.summary` alongside the latest `30` raw messages.
- Temporary Chat mode omits `search_knowledge` and `search_past_chats` declarations from the router and skips persistent memory reads/writes.

## 14 Built-In Tools (`src/agent/tools/`)

- **Compute & Dev:** `calculator` (safe recursive-descent parser), `unit_converter`, `text_stats`, `dev_utils`, `timezone`, `current_datetime`
- **Web & Live Data:** `weather`, `news` (tag-aware XML RSS parser), `web_search`, `web_fetch` (DNS SSRF-safe + 2 MB cap), `github_repo`, `dictionary`
- **Memory & Knowledge:** `search_knowledge` (Atlas Hybrid RAG, doc-title-aware + PDF follow-ups), `search_past_chats` (latest 15 `Chat.summary` items)

## Parent-Child Hybrid RAG

1. **Ingest (`src/lib/ai/knowledge.ts`):** `chunkParentChild()` splits documents by headings/paragraphs into parent sections (~1,200 chars) and tight child chunks (~350 chars, 60-char overlap).
2. **Embed:** `embedDocuments()` batches child chunks (50/request) via Gemini REST API (`gemini-embedding-001`, 768 dims).
3. **Retrieve (`search_knowledge`):**
   - Atlas `$vectorSearch` (`knowledge_vector_index`, cosine, filtered by `userId`, `MIN_VECTOR_SCORE = 0.62`).
   - Atlas BM25 `$search` (`knowledge_text_index`, filtered by `userId`).
   - **Reciprocal Rank Fusion (`k=60`)** + cross-score reranking (`fuseAndRerank`).
   - Deduplicates by `parentIndex` and injects rich `parentText` with numbered `[1]`, `[2]` citations.
4. **Corrective RAG Retry:** If `search_knowledge` returns 0 matches on first pass, `grade_knowledge` strips filler words and retries once.

## Eval Results (`npm run eval` — Offline Fixtures)

- **RAG Retrieval (local hybrid helper):** Recall@1 `83%` · Recall@3 `100%` · MRR `0.92` (3 synthetic docs / 6 queries)
- **Tool Schemas:** `14/14` unique JSON schemas validated
- **Guardrails (deterministic regex layer):** Block Rate `100%` (`12/12`) · False Positives `0%` (`0/8`)

For live Atlas + Gemini evaluation (12 docs / 24 queries against a separate `citeflow_eval` DB), run `npm run eval:atlas` manually (excluded from CI).
