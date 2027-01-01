/**
 * Native LLM Function / Tool-Calling Router powered by FreeAI (OpenAI-compatible).
 * Sends `TOOL_REGISTRY` JSON schemas directly to the model so it selects 0, 1,
 * or multiple tools with exact structured arguments — zero regex routing!
 * Gemini is reserved exclusively for document chunk embeddings.
 */
import { traceable } from "langsmith/traceable";
import { TOOL_REGISTRY } from "@/agent/tools";
import type { ToolCall, ToolParamSchema } from "@/agent/tools/types";
import {
  DEFAULT_FREEAI_MODEL,
  freeAiChatCompletion,
  getFreeAIConfig,
  type OpenAIMessage,
  type OpenAIToolDefinition,
} from "@/lib/ai/freeai";
import { logger } from "@/lib/core/logger";
import { FREEAI_MODELS, type ChatMessage } from "@/types/chat";

const RETRYABLE_ROUTER_STATUSES = new Set([429, 502, 503, 504]);
const MAX_ROUTER_RETRIES = 2;

function isTimeoutError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === "TimeoutError" || err.name === "AbortError")
  );
}

function getRouterModelCandidates(): string[] {
  const preferred =
    process.env.FREEAI_ROUTER_MODEL ||
    getFreeAIConfig()?.model ||
    DEFAULT_FREEAI_MODEL;
  const fallbacks = FREEAI_MODELS.map((m) => m.id).filter(
    (id) => id !== preferred
  );
  return [preferred, ...fallbacks].slice(0, MAX_ROUTER_RETRIES + 1);
}

const OWNER_TOOL_DEFINITION: OpenAIToolDefinition = {
  type: "function",
  function: {
    name: "get_owner_info",
    description:
      "Call ONLY when the user asks about CiteFlow itself, its creator/owner/developer (Sudhanshu Shukla), or Sudhanshu's GitHub/LinkedIn/portfolio/email. Do NOT call for general coding or GitHub repo questions.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
};

const CAPABILITIES_TOOL_DEFINITION: OpenAIToolDefinition = {
  type: "function",
  function: {
    name: "get_capabilities",
    description:
      "Call ONLY when the user asks what CiteFlow can do, which tools/features are available, or asks 'kya kar sakte ho' / 'kaunse tools hain'.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
};

function toOpenAIParameters(
  schema: ToolParamSchema
): OpenAIToolDefinition["function"]["parameters"] {
  const properties: OpenAIToolDefinition["function"]["parameters"]["properties"] =
    {};
  for (const [key, prop] of Object.entries(schema.properties)) {
    properties[key] = {
      type: prop.type.toLowerCase() as "string" | "number" | "boolean",
      description: prop.description,
    };
  }
  return {
    type: "object",
    properties,
    ...(schema.required && schema.required.length > 0
      ? { required: schema.required }
      : {}),
  };
}

export interface RouteDecision {
  toolCalls: ToolCall[];
  includeOwnerInfo: boolean;
  includeCapabilities: boolean;
}

const ROUTER_SYSTEM_INSTRUCTION = `You are CiteFlow's tool router.
Inspect the user's latest message (using recent conversation context for follow-ups) and call the matching tool(s) whenever they would make the answer more accurate. The user does not need to ask you to use a tool.
Rules:
- Support English, Hinglish, typos, multi-tool requests, and follow-ups naturally:
  - After a weather question, "now for Ludhiana" -> call \`weather\` with Ludhiana.
  - After a PDF/notes/document question (e.g. "When was NCEC founded from my pdf?"), follow-ups about the same entity/topic (e.g. "Where is NCEC headquartered?") -> ALWAYS call \`search_knowledge\` again.
- If the answer needs current data, a calculation, a URL or the user's files, ALWAYS call the tool. Never answer these from memory.
- Whenever the user asks to search, look up, or get a summary/info from the web, DuckDuckGo, or Wikipedia (even for famous topics like "summary of YouTube from Wikipedia"), ALWAYS call \`web_search\`.
- Only skip tools for greetings, small talk, opinions, coding help, or conceptual explanations that do NOT ask for Wikipedia/web lookup, live data, calculation, URLs, or saved files.
- Only call \`search_knowledge\` when the user asks about their uploaded PDFs, saved notes, documents, resume, syllabus, or follows up on a topic from a previous PDF/knowledge question.
- Only call \`search_past_chats\` when the user refers to an earlier/previous conversation.
- Do NOT answer the user directly — only emit tool calls (or none).`;

function parseToolArgs(
  raw: string | Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export const routeToolsWithLLM = traceable(
  async (
    query: string,
    options: {
      temporary: boolean;
      history?: ChatMessage[];
      docTitles?: string[];
      memories?: string[];
    }
  ): Promise<RouteDecision> => {
    const trimmed = query.trim();
    if (!trimmed) {
      return {
        toolCalls: [],
        includeOwnerInfo: false,
        includeCapabilities: false,
      };
    }

    const availableTools = TOOL_REGISTRY.filter((tool) =>
      options.temporary
        ? tool.name !== "search_knowledge" && tool.name !== "search_past_chats"
        : true
    );

    const tools: OpenAIToolDefinition[] = [
      ...availableTools.map((tool) => ({
        type: "function" as const,
        function: {
          name: tool.name,
          description: tool.description,
          parameters: toOpenAIParameters(tool.parameters),
        },
      })),
      OWNER_TOOL_DEFINITION,
      CAPABILITIES_TOOL_DEFINITION,
    ];

    // Include the last few turns so the router can resolve follow-ups ("now for Ludhiana")
    const recentHistory: OpenAIMessage[] = (options.history ?? [])
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-6)
      .map((m) => ({
        role: m.role,
        content: m.content.slice(0, 500),
      }));

    const docContext =
      !options.temporary && options.docTitles && options.docTitles.length > 0
        ? `\nUser's uploaded Knowledge documents: ${options.docTitles.map((t) => `"${t}"`).join(", ")}.`
        : "";

    const memoryContext =
      !options.temporary && options.memories && options.memories.length > 0
        ? `\nSaved user facts (use only to resolve references like "my city" or "my timezone" in tool arguments). If the user asks about weather without naming a city, use their saved city:\n${options.memories.map((m) => `- ${m}`).join("\n")}`
        : "";

    const candidates = getRouterModelCandidates();
    const messages: OpenAIMessage[] = [
      {
        role: "system",
        content: ROUTER_SYSTEM_INSTRUCTION + docContext + memoryContext,
      },
      ...recentHistory,
      { role: "user", content: trimmed },
    ];

    for (let i = 0; i < candidates.length; i++) {
      const model = candidates[i];
      try {
        const result = await freeAiChatCompletion({
          model,
          temperature: 0,
          maxTokens: 512,
          reasoning: { max_tokens: 200 },
          timeoutMs: 12_000,
          tools,
          toolChoice: "auto",
          messages,
        });

        if (!result.ok) {
          if (!result.status) {
            // Missing API key — no point retrying other models
            return {
              toolCalls: [],
              includeOwnerInfo: false,
              includeCapabilities: false,
            };
          }

          const retryable =
            RETRYABLE_ROUTER_STATUSES.has(result.status) &&
            i < candidates.length - 1;
          logger.warn("FreeAI tool router returned non-OK status", {
            model,
            attempt: i + 1,
            status: result.status,
            retrying: retryable,
          });
          if (retryable) continue;

          return {
            toolCalls: [],
            includeOwnerInfo: false,
            includeCapabilities: false,
          };
        }

        const message = result.data.choices?.[0]?.message;
        const rawCalls = message?.tool_calls ?? [];
        if (rawCalls.length === 0) {
          logger.debug("FreeAI tool router selected no tools", {
            model,
            queryPreview: trimmed.slice(0, 60),
            hadContent: Boolean(message?.content),
          });
        }
        const validNames = new Set(availableTools.map((t) => t.name));

        const toolCalls: ToolCall[] = [];
        let includeOwnerInfo = false;
        let includeCapabilities = false;

        for (const tc of rawCalls) {
          const name = tc.function?.name;
          if (!name) continue;
          if (name === "get_owner_info") {
            includeOwnerInfo = true;
            continue;
          }
          if (name === "get_capabilities") {
            includeCapabilities = true;
            continue;
          }
          if (validNames.has(name)) {
            toolCalls.push({
              name,
              args: parseToolArgs(tc.function?.arguments),
            });
          }
        }

        return {
          toolCalls: toolCalls.slice(0, 5),
          includeOwnerInfo,
          includeCapabilities,
        };
      } catch (err) {
        const timeout = isTimeoutError(err);
        const retryable = timeout && i < candidates.length - 1;
        logger.warn("FreeAI tool router request failed", {
          model,
          attempt: i + 1,
          reason: timeout ? "timeout" : err instanceof Error ? err.message : "unknown",
          retrying: retryable,
        });
        if (retryable) continue;

        return {
          toolCalls: [],
          includeOwnerInfo: false,
          includeCapabilities: false,
        };
      }
    }

    return {
      toolCalls: [],
      includeOwnerInfo: false,
      includeCapabilities: false,
    };
  },
  { name: "router:freeai_tool_calling", run_type: "chain" }
);
