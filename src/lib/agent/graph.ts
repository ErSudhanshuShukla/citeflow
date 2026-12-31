/**
 * CiteFlow LangGraph Agent Pipeline:
 *   START -> input_guard -> (blocked ? END : router) -> execute_tools
 *         -> grade_knowledge (Corrective RAG retry) -> prepare_prompt -> END
 *
 * All nodes and tools emit live `AgentStep` events for the UI and are
 * traced via LangSmith when `LANGSMITH_TRACING=true` is configured.
 */
import crypto from "crypto";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { traceable } from "langsmith/traceable";
import { runInputGuard } from "@/lib/agent/guardrails";
import {
  TOOL_REGISTRY,
  isExplicitKnowledgeQuery,
  runKnowledgeSearch,
  type ToolResult,
} from "@/lib/agent/tools";
import { logger } from "@/lib/logger";
import {
  MAX_MEMORIES_PER_USER,
  buildMemorySystemContext,
  extractMemoryCandidates,
} from "@/lib/memory";
import { connectDB } from "@/lib/mongodb";
import { OWNER_SYSTEM_INFO, isOwnerQuery } from "@/lib/owner";
import { buildRagSystemContext, type RetrievedChunk } from "@/lib/rag";
import User from "@/models/User";
import type { AgentStep, ChatMessage } from "@/types/chat";

const DEFAULT_SYSTEM_PROMPT =
  "You are CiteFlow, a helpful, concise AI assistant. Answer the user directly using any reference context provided below. Do not output tool/function call syntax.";

const TOOL_REASONS: Record<string, string> = {
  calculator: "detected math expression",
  unit_converter: "detected unit conversion",
  text_stats: "requested word/character stats",
  dev_utils: "requested dev utility",
  timezone: "asked time for a city/zone",
  current_datetime: "asked current date/time",
  dictionary: "asked word definition",
  github_repo: "detected GitHub repo",
  weather: "asked live weather",
  news: "asked live headlines",
  web_search: "needed web/Wikipedia summary",
  web_fetch: "detected URL to read",
  search_past_chats: "referenced earlier chats",
  search_knowledge: "checking saved notes & PDFs",
};

const CAPABILITIES_QUERY_PATTERN =
  /\b(what tools|which tools|your tools|available tools|capabilities|what can you do|kya kar sakte|kaunse tools|konse tools)\b/i;

function buildCapabilitiesPrompt(): string {
  const list = TOOL_REGISTRY.map(
    (t) => `- ${t.name.replace(/_/g, " ")}: ${t.description}`
  ).join("\n");
  return `When asked about your capabilities, mention these built-in features:\n${list}`;
}

const AgentState = Annotation.Root({
  messages: Annotation<ChatMessage[]>(),
  query: Annotation<string>(),
  userId: Annotation<string>(),
  temporary: Annotation<boolean>(),
  activeChatId: Annotation<string | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  selectedTools: Annotation<string[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  toolResults: Annotation<ToolResult[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  ragChunks: Annotation<RetrievedChunk[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  retriedRag: Annotation<boolean>({
    reducer: (_, next) => next,
    default: () => false,
  }),
  includeOwnerInfo: Annotation<boolean>({
    reducer: (_, next) => next,
    default: () => false,
  }),
  systemPrompt: Annotation<string>({
    reducer: (_, next) => next,
    default: () => DEFAULT_SYSTEM_PROMPT,
  }),
  blocked: Annotation<boolean>({
    reducer: (_, next) => next,
    default: () => false,
  }),
  blockedMessage: Annotation<string | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
});

export interface AgentRunInput {
  messages: ChatMessage[];
  userId: string;
  temporary: boolean;
  activeChatId?: string | null;
  onStep?: (step: AgentStep) => void;
}

export interface AgentRunOutput {
  systemPrompt: string;
  sanitizedMessages: ChatMessage[];
  ragChunks: RetrievedChunk[];
  usedTools: string[];
  blockedMessage?: string;
}

// Broadens a weak query for a second RAG pass (Corrective RAG without extra LLM calls)
function refineQuery(rawQuery: string): string {
  return rawQuery
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(
      /\b(what|where|when|which|who|how|why|can|could|tell|explain|summarize|from|my|notes?|pdf|document|file|about|please|give|show|is|are|was|were|the|and|for)\b/g,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
}

export async function runCiteFlowAgent({
  messages,
  userId,
  temporary,
  activeChatId = null,
  onStep,
}: AgentRunInput): Promise<AgentRunOutput> {
  const emit = (step: AgentStep) => onStep?.(step);
  const latestQuery = messages[messages.length - 1]?.content ?? "";

  const tracedInputGuard = traceable(
    async (query: string) => runInputGuard(query),
    { name: "guard:input", run_type: "chain" }
  );

  const graph = new StateGraph(AgentState)
    .addNode("input_guard", async (state) => {
      const startedAt = Date.now();
      emit({ id: "guard", label: "Checking safety", status: "running" });
      const check = await tracedInputGuard(state.query);
      const durationMs = Date.now() - startedAt;

      if (!check.allowed) {
        emit({
          id: "guard",
          label: "Blocked unsafe request",
          detail: check.blockReason,
          status: "error",
          durationMs,
        });
        return {
          blocked: true,
          blockedMessage:
            check.refusalMessage ?? "I can't fulfill that request.",
        };
      }

      const redactionNote =
        check.redactions.length > 0
          ? `Redacted ${check.redactions.join(", ")}`
          : "Passed safety checks";

      emit({
        id: "guard",
        label: "Checked safety",
        detail: redactionNote,
        status: "done",
        durationMs,
      });

      if (check.sanitizedQuery !== state.query) {
        const updatedMessages = state.messages.map((msg, idx) =>
          idx === state.messages.length - 1
            ? { ...msg, content: check.sanitizedQuery }
            : msg
        );
        return {
          query: check.sanitizedQuery,
          messages: updatedMessages,
          blocked: false,
          blockedMessage: null,
        };
      }

      return { blocked: false, blockedMessage: null };
    })
    .addNode("router", async (state) => {
      const startedAt = Date.now();
      emit({
        id: "route",
        label: "Analyzing request",
        status: "running",
      });

      const ctx = {
        query: state.query,
        userId: state.userId,
        temporary: state.temporary,
        activeChatId: state.activeChatId,
      };
      const includeOwnerInfo = isOwnerQuery(state.messages);
      const matchedTools = TOOL_REGISTRY.filter((t) => t.shouldRun(ctx));
      const selectedTools = matchedTools.map((t) => t.name);

      const detailParts: string[] = [];
      if (includeOwnerInfo) detailParts.push("Owner profile (asked about CiteFlow)");
      if (matchedTools.length > 0) {
        detailParts.push(
          matchedTools
            .map((t) => {
              const name = t.name.replace(/_/g, " ");
              const reason = TOOL_REASONS[t.name];
              return reason ? `${name} (${reason})` : name;
            })
            .join(" · ")
        );
      }

      emit({
        id: "route",
        label: "Analyzed request",
        detail:
          detailParts.length > 0
            ? `Selected: ${detailParts.join(" · ")}`
            : "No tools needed — answering directly",
        status: "done",
        durationMs: Date.now() - startedAt,
      });

      return { includeOwnerInfo, selectedTools };
    })
    .addNode("execute_tools", async (state) => {
      const ctx = {
        query: state.query,
        userId: state.userId,
        temporary: state.temporary,
        activeChatId: state.activeChatId,
      };

      const toolsToRun = TOOL_REGISTRY.filter((t) =>
        state.selectedTools.includes(t.name)
      );
      if (toolsToRun.length === 0) return { toolResults: [], ragChunks: [] };

      const results: ToolResult[] = [];
      let ragChunks: RetrievedChunk[] = [];

      await Promise.all(
        toolsToRun.map(async (tool) => {
          const stepId = `tool-${tool.name}`;
          const startedAt = Date.now();
          emit({
            id: stepId,
            label: tool.label,
            status: "running",
          });

          try {
            const res = await tool.execute(ctx);
            const durationMs = Date.now() - startedAt;
            if (!res) {
              emit({
                id: stepId,
                label: tool.label,
                detail: "No match",
                status: "skipped",
                durationMs,
              });
              return;
            }
            results.push(res);
            if (res.chunks && res.chunks.length > 0) {
              ragChunks = res.chunks;
            }
            emit({
              id: stepId,
              label: res.label,
              detail: res.detail,
              status: "done",
              durationMs,
            });
          } catch (err) {
            logger.warn("Agent tool failed", { tool: tool.name, error: err });
            emit({
              id: stepId,
              label: tool.label,
              detail: "Skipped (unavailable)",
              status: "error",
              durationMs: Date.now() - startedAt,
            });
          }
        })
      );

      return { toolResults: results, ragChunks };
    })
    .addNode("grade_knowledge", async (state) => {
      if (
        state.temporary ||
        state.retriedRag ||
        !state.selectedTools.includes("search_knowledge")
      ) {
        return {};
      }

      // Only retry when user explicitly referenced notes/docs and first pass had no hits
      if (state.ragChunks.length > 0 || !isExplicitKnowledgeQuery(state.query)) {
        return {};
      }

      const refined = refineQuery(state.query);
      if (!refined || refined === state.query.toLowerCase().trim()) {
        return { retriedRag: true };
      }

      emit({
        id: "rag-retry",
        label: "Refining search query",
        detail: refined,
        status: "running",
      });

      try {
        const retryChunks = await runKnowledgeSearch(refined, state.userId);
        emit({
          id: "rag-retry",
          label: "Refined search query",
          detail:
            retryChunks.length > 0
              ? `Found ${retryChunks.length} matching passage${retryChunks.length === 1 ? "" : "s"}`
              : "No additional matches",
          status: "done",
        });
        return { ragChunks: retryChunks, retriedRag: true };
      } catch (err) {
        logger.warn("RAG retry failed", { error: err });
        emit({
          id: "rag-retry",
          label: "Refining search query",
          status: "skipped",
        });
        return { retriedRag: true };
      }
    })
    .addNode("prepare_prompt", async (state) => {
      const startedAt = Date.now();
      const blocks: string[] = [DEFAULT_SYSTEM_PROMPT];
      const contextNotes: string[] = [];

      // Only list built-in capabilities when asked (prevents free models from echoing tool names)
      if (CAPABILITIES_QUERY_PATTERN.test(state.query)) {
        blocks.push(buildCapabilitiesPrompt());
        contextNotes.push("tool overview");
      }

      // Always-on persistent User Memory (skipped in Temporary Chat mode)
      if (!state.temporary) {
        try {
          await connectDB();
          const user = await User.findById(state.userId).select("memories");
          if (user) {
            const candidates = extractMemoryCandidates(state.query);
            let added = 0;

            for (const candidate of candidates) {
              const exists = user.memories.some(
                (m) => m.content.toLowerCase() === candidate.toLowerCase()
              );
              if (!exists && user.memories.length < MAX_MEMORIES_PER_USER) {
                user.memories.push({
                  id: crypto.randomBytes(6).toString("hex"),
                  content: candidate,
                  createdAt: new Date(),
                });
                added += 1;
              }
            }

            if (added > 0) {
              await user.save();
              emit({
                id: "memory-save",
                label: "Saved to memory",
                detail: candidates.slice(0, added).join(" · "),
                status: "done",
              });
            }

            const memoryBlock = buildMemorySystemContext(
              user.memories.map((m) => m.content)
            );
            if (memoryBlock) {
              blocks.push(memoryBlock);
              contextNotes.push(
                `${user.memories.length} memor${user.memories.length === 1 ? "y" : "ies"}`
              );
            }
          }
        } catch (memErr) {
          logger.warn("User memory load/save skipped", { error: memErr });
        }
      }

      if (state.includeOwnerInfo) {
        blocks.push(OWNER_SYSTEM_INFO);
        contextNotes.push("owner info");
      }

      let toolBlocksAdded = 0;
      for (const toolResult of state.toolResults) {
        if (toolResult.contextBlock) {
          blocks.push(toolResult.contextBlock);
          toolBlocksAdded += 1;
        }
      }
      if (toolBlocksAdded > 0) {
        contextNotes.push(
          `${toolBlocksAdded} tool result${toolBlocksAdded === 1 ? "" : "s"}`
        );
      }

      const ragBlock = buildRagSystemContext(state.ragChunks);
      if (ragBlock) {
        blocks.push(ragBlock);
        contextNotes.push(
          `${state.ragChunks.length} RAG source${state.ragChunks.length === 1 ? "" : "s"}`
        );
      }

      if (contextNotes.length > 0) {
        emit({
          id: "context",
          label: "Prepared context",
          detail: `Injected ${contextNotes.join(" · ")}`,
          status: "done",
          durationMs: Date.now() - startedAt,
        });
      }

      return { systemPrompt: blocks.join("\n\n") };
    })
    .addEdge(START, "input_guard")
    .addConditionalEdges("input_guard", (state) =>
      state.blocked ? "blocked" : "safe",
      { blocked: END, safe: "router" }
    )
    .addEdge("router", "execute_tools")
    .addEdge("router", "execute_tools")
    .addEdge("execute_tools", "grade_knowledge")
    .addEdge("grade_knowledge", "prepare_prompt")
    .addEdge("prepare_prompt", END)
    .compile();

  const tracedInvoke = traceable(
    async () =>
      graph.invoke({
        messages,
        query: latestQuery,
        userId,
        temporary,
        activeChatId,
      }),
    {
      name: "citeflow_agent",
      run_type: "chain",
      metadata: {
        temporary,
        messageCount: messages.length,
      },
    }
  );

  const finalState = await tracedInvoke();

  return {
    systemPrompt: finalState.systemPrompt,
    sanitizedMessages: finalState.messages,
    ragChunks: finalState.ragChunks,
    usedTools: finalState.toolResults.map((r) => r.name),
    blockedMessage: finalState.blockedMessage ?? undefined,
  };
}
