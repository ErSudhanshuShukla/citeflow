/**
 * Live MongoDB Atlas Hybrid RAG evaluation (`npm run eval:atlas`).
 * - Uses a SEPARATE test database (`EVAL_MONGODB_URI` or derived `citeflow_eval`).
 * - Refuses to run against the production `citeflow` database.
 * - Uploads 12 real sample docs using `createKnowledgeDocument()` (chunkParentChild + Gemini embeddings).
 * - Executes 24 real queries through `runKnowledgeSearch()` (exact searchKnowledge.ts path).
 * - Prints real Recall@1, Recall@3, and MRR, then deletes all test data in `afterAll`.
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runKnowledgeSearch } from "@/agent/tools/searchKnowledge";
import { createKnowledgeDocument } from "@/lib/ai/knowledge";
import { connectDB } from "@/lib/core/mongodb";
import KnowledgeDoc from "@/models/Document";
import KnowledgeChunk from "@/models/KnowledgeChunk";

function loadEnvFile(filename: string) {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const content = fs.readFileSync(fullPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

function resolveEvalMongoUri(): string {
  if (process.env.EVAL_MONGODB_URI) {
    return process.env.EVAL_MONGODB_URI;
  }
  const baseUri = process.env.MONGODB_URI;
  if (!baseUri) {
    throw new Error(
      "Missing EVAL_MONGODB_URI or MONGODB_URI. Set EVAL_MONGODB_URI in .env.local pointing to a separate test database (e.g. citeflow_eval)."
    );
  }
  const url = new URL(baseUri);
  const currentDb = url.pathname.replace(/^\//, "");
  url.pathname = currentDb && currentDb.includes("eval") ? `/${currentDb}` : "/citeflow_eval";
  return url.toString();
}

function getDbName(uri: string): string {
  return new URL(uri).pathname.replace(/^\//, "") || "(default)";
}

const SAMPLE_DOCS: Array<{ title: string; content: string }> = [
  {
    title: "Next.js 16 App Router Guide",
    content: `# Next.js 16 Architecture
CiteFlow runs on Next.js 16.5.3 with Turbopack, cacheComponents enabled, and partialPrefetching enabled.

## Server and Client Split
The root page.tsx is a thin Server Component that wraps HomeWorkspace inside a Suspense boundary with WorkspaceSkeleton. Shared read-only chats use Partial Prerendering (PPR) with generateMetadata and robots noindex.`,
  },
  {
    title: "MongoDB Indexing Playbook",
    content: `# MongoDB Indexes
Always order compound indexes by equality, sort, and range (ESR rule).

## CiteFlow Indexes
The chats collection uses { userId: 1, isPinned: -1, updatedAt: -1 } for the sidebar aggregation pipeline, and a partial unique index on shareId for active public links to prevent E11000 duplicate key errors.`,
  },
  {
    title: "Parent-Child Hybrid RAG Spec",
    content: `# Hybrid RAG Pipeline
Documents are split into structure-aware parent sections (~1,200 characters) and tight child chunks (~350 characters with 60-character overlap).

## Fusion and Reranking
Retrieval combines Atlas $vectorSearch (Gemini 768-dim cosine vectors, MIN_VECTOR_SCORE=0.62) and Atlas BM25 $search using Reciprocal Rank Fusion (k=60), followed by a cross-score reranker.`,
  },
  {
    title: "Auth.js v5 Session Architecture",
    content: `# Google OAuth & JWT
CiteFlow authenticates users via Auth.js v5 with Google OAuth and JWT session strategy.

## Ownership Enforcement
Every API route validates session.user.id via requireUser() and scopes all MongoDB queries by userId to prevent IDOR cross-user access.`,
  },
  {
    title: "Upstash Rate Limiting & Quotas",
    content: `# Tiered Quotas
CiteFlow enforces a burst limit of 8 requests per minute and a daily UTC limit of 25 messages per user using Upstash Redis with a bounded 5,000-key in-memory fallback.

## Privacy-Safe Quota Keys
Quota keys are derived using SHA-256 of the lowercase email address so deleting and recreating an account cannot reset limits. Admin exemptions are strictly opt-in via ADMIN_EMAIL.`,
  },
  {
    title: "SSRF Defense in Web Fetch",
    content: `# Safe Webpage Reader
The web_fetch tool validates public HTTP/HTTPS URLs, resolves all DNS records via node:dns/promises to reject private IPv4/IPv6 ranges (including 169.254.169.254 and 127.0.0.1), disables automatic redirects to re-validate redirect targets, and caps response streams at 2 MB.`,
  },
  {
    title: "FreeAI Reasoning Optimization",
    content: `# Nemotron Reasoning Controls
Live benchmarking against nemotron-3.5-lightning-free showed internal reasoning consumed ~470 tokens, truncating responses at max_tokens=160.

## Per-Task Tuning
Utility tasks (memory extraction, chat summary, and JSON safety classifier) use reasoning_effort="none" for an 8.4x speedup. The tool router caps reasoning via reasoning: { max_tokens: 200 } to keep multi-turn follow-ups accurate and fast.`,
  },
  {
    title: "Hybrid Input & Output Guardrails",
    content: `# Two-Layer Safety
Layer 1 runs deterministic local regex checks (<1ms) to block obvious English/Hinglish/obfuscated prompt injections and redact emails, US/Indian phone numbers, API keys, and DB URIs before any LLM sees them.

## LLM Safety Classifier
Layer 2 skips short greetings (<20 chars) and calls FreeAI with response_format json_object to detect paraphrased injections, failing open on timeout.`,
  },
  {
    title: "Atomic Chat Persistence Design",
    content: `# Zero-Leak Stop Behavior
Instead of writing the user prompt before streaming starts, POST /api/chat persists both the user prompt and completed assistant reply together via persistCompletedTurn() only after the stream finishes cleanly.

## Background Tasks
Post-turn chat summaries and LLM memory extraction are scheduled via Next.js 16 after() so they complete reliably after the HTTP stream closes.`,
  },
  {
    title: "NCEC Company Overview",
    content: `# NCEC Profile
NCEC (National Clean Energy Consortium) was founded in 2018 by Dr. Meera Nair to accelerate grid-scale battery storage adoption across India.

## Headquarters and Operations
NCEC is headquartered in Pune, Maharashtra, with regional testing labs in Chennai and Ahmedabad.`,
  },
  {
    title: "PWA & SEO Configuration",
    content: `# Installable Progressive Web App
CiteFlow provides manifest.ts with standalone display mode, unified #000000 themeColor/background_color, PNG icons (192, 512, maskable, 180 Apple touch), and a minimal Service Worker registered only in production.

## SEO Controls
robots.ts allows indexing / while disallowing /api/ and /share/. Shared chat pages emit robots noindex, nofollow metadata.`,
  },
  {
    title: "Tool Registry & Native Routing",
    content: `# Single Source of Truth
TOOL_REGISTRY in src/agent/tools/index.ts defines 14 single-file tools with JSON parameter schemas. The same registry drives both OpenAI-compatible function calling in router.ts and the dynamic capabilities summary in graph.ts.

## Built-in Zero-Key Tools
Tools include calculator (recursive-descent parser, no eval), weather (Open-Meteo), news (tag-aware XML RSS reader), web_search (DuckDuckGo + Wikipedia), github_repo, dictionary, timezone, unit_converter, text_stats, and dev_utils.`,
  },
];

const EVAL_QUERIES: Array<{ query: string; expectedTitle: string }> = [
  { query: "How does CiteFlow configure cacheComponents and PPR?", expectedTitle: "Next.js 16 App Router Guide" },
  { query: "What Suspense fallback wraps HomeWorkspace?", expectedTitle: "Next.js 16 App Router Guide" },
  { query: "How to prevent E11000 duplicate key errors on shareId?", expectedTitle: "MongoDB Indexing Playbook" },
  { query: "What index order does CiteFlow use for the sidebar chat query?", expectedTitle: "MongoDB Indexing Playbook" },
  { query: "How big are parent sections and child chunks in the RAG pipeline?", expectedTitle: "Parent-Child Hybrid RAG Spec" },
  { query: "What constant k is used in Reciprocal Rank Fusion?", expectedTitle: "Parent-Child Hybrid RAG Spec" },
  { query: "Which OAuth provider and session strategy does CiteFlow use?", expectedTitle: "Auth.js v5 Session Architecture" },
  { query: "How does CiteFlow prevent IDOR cross-user access?", expectedTitle: "Auth.js v5 Session Architecture" },
  { query: "What is the burst limit and daily message quota?", expectedTitle: "Upstash Rate Limiting & Quotas" },
  { query: "Why are quota keys hashed with SHA-256 of the email?", expectedTitle: "Upstash Rate Limiting & Quotas" },
  { query: "How does web_fetch block SSRF attacks to 169.254.169.254?", expectedTitle: "SSRF Defense in Web Fetch" },
  { query: "What is the maximum response byte size cap for web_fetch?", expectedTitle: "SSRF Defense in Web Fetch" },
  { query: "Why did memory extraction truncate at max_tokens=160?", expectedTitle: "FreeAI Reasoning Optimization" },
  { query: "What reasoning max_tokens cap does the tool router use?", expectedTitle: "FreeAI Reasoning Optimization" },
  { query: "How are API keys and DB URIs masked before reaching an LLM?", expectedTitle: "Hybrid Input & Output Guardrails" },
  { query: "When does the Layer 2 LLM safety classifier skip a message?", expectedTitle: "Hybrid Input & Output Guardrails" },
  { query: "How does CiteFlow guarantee stopped chats are not saved to MongoDB?", expectedTitle: "Atomic Chat Persistence Design" },
  { query: "Which Next.js 16 API runs post-turn summary and memory tasks?", expectedTitle: "Atomic Chat Persistence Design" },
  { query: "When was NCEC founded and who founded it?", expectedTitle: "NCEC Company Overview" },
  { query: "Where is NCEC headquartered?", expectedTitle: "NCEC Company Overview" },
  { query: "Which routes are disallowed in robots.ts?", expectedTitle: "PWA & SEO Configuration" },
  { query: "What themeColor is configured for the standalone PWA?", expectedTitle: "PWA & SEO Configuration" },
  { query: "How does calculator avoid using eval()?", expectedTitle: "Tool Registry & Native Routing" },
  { query: "Where is TOOL_REGISTRY defined as the single source of truth?", expectedTitle: "Tool Registry & Native Routing" },
];

describe("Live Atlas Hybrid RAG Eval (`eval:atlas`)", () => {
  const testUserId = new mongoose.Types.ObjectId().toString();
  let evalDbName = "";

  beforeAll(async () => {
    loadEnvFile(".env.local");
    loadEnvFile(".env.production");

    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is required to run real embeddings in eval:atlas.");
    }

    const evalUri = resolveEvalMongoUri();
    evalDbName = getDbName(evalUri);

    if (evalDbName === "citeflow") {
      throw new Error(
        "Refusing to run eval:atlas against production database 'citeflow'. Set EVAL_MONGODB_URI to a separate test database."
      );
    }

    process.env.MONGODB_URI = evalUri;
    console.log(`\n[eval:atlas] Target test DB: "${evalDbName}" | Test user: ${testUserId}`);

    await connectDB();

    for (const doc of SAMPLE_DOCS) {
      await createKnowledgeDocument({
        userId: testUserId,
        title: doc.title,
        content: doc.content,
      });
    }

    const chunkCount = await KnowledgeChunk.countDocuments({ userId: testUserId });
    console.log(`[eval:atlas] Uploaded ${SAMPLE_DOCS.length} docs (${chunkCount} chunks) with real Gemini embeddings.`);

    // Wait briefly for Atlas Search/Vector indexes to reflect freshly inserted test docs
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      const probe = await runKnowledgeSearch("NCEC founded 2018", testUserId).catch(
        (err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err);
          throw new Error(
            `Atlas search failed on test DB "${evalDbName}". Ensure indexes 'knowledge_vector_index' (768 dims cosine + userId filter) and 'knowledge_text_index' (userId, text, docTitle) exist on "${evalDbName}.knowledgechunks". Original error: ${msg}`
          );
        }
      );
      if (probe.length > 0) break;
      await new Promise((r) => setTimeout(r, 2_000));
    }
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      const [chunksRes, docsRes] = await Promise.all([
        KnowledgeChunk.deleteMany({ userId: testUserId }),
        KnowledgeDoc.deleteMany({ userId: testUserId }),
      ]);
      console.log(
        `[eval:atlas] Cleaned up test data in "${evalDbName}": ${docsRes.deletedCount} docs, ${chunksRes.deletedCount} chunks.`
      );
      await mongoose.disconnect();
    }
  });

  it("measures real Recall@1, Recall@3, and MRR through runKnowledgeSearch()", async () => {
    let hitAt1 = 0;
    let hitAt3 = 0;
    let mrrSum = 0;

    for (const tc of EVAL_QUERIES) {
      const results = await runKnowledgeSearch(tc.query, testUserId);
      const rankIdx = results.findIndex((r) => r.docTitle === tc.expectedTitle);

      if (rankIdx === 0) hitAt1 += 1;
      if (rankIdx !== -1 && rankIdx < 3) {
        hitAt3 += 1;
        mrrSum += 1 / (rankIdx + 1);
      }

      const status = rankIdx === -1 ? "MISS" : `@${rankIdx + 1}`;
      console.log(`  [${status.padEnd(4)}] ${tc.query} -> ${results[0]?.docTitle ?? "(none)"}`);
    }

    const total = EVAL_QUERIES.length;
    const recall1 = hitAt1 / total;
    const recall3 = hitAt3 / total;
    const mrr = mrrSum / total;

    console.log(
      `\nEVAL [ATLAS LIVE] DB="${evalDbName}" Docs=${SAMPLE_DOCS.length} Queries=${total} | Recall@1=${(recall1 * 100).toFixed(1)}% (${hitAt1}/${total}) | Recall@3=${(recall3 * 100).toFixed(1)}% (${hitAt3}/${total}) | MRR=${mrr.toFixed(3)}\n`
    );

    expect(total).toBeGreaterThanOrEqual(20);
    expect(SAMPLE_DOCS.length).toBeGreaterThanOrEqual(10);
  });
});
