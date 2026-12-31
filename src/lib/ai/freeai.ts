/**
 * Unified FreeAI (OpenAI-compatible) client used across chat streaming,
 * native LLM tool calling, background chat summaries, and memory extraction.
 * Gemini is reserved exclusively for document chunk embeddings.
 */
import { ExternalServiceError } from "@/lib/core/errors";
import { logger } from "@/lib/core/logger";
import { FREEAI_MODELS } from "@/types/chat";

export const DEFAULT_FREEAI_BASE_URL = "https://www.freeai.com/api/v1";
export const DEFAULT_FREEAI_MODEL = "auto/chat:free";

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

export interface OpenAIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OpenAIToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<
        string,
        {
          type: "string" | "number" | "boolean";
          description: string;
        }
      >;
      required?: string[];
    };
  };
}

export interface OpenAIToolCall {
  function?: {
    name?: string;
    arguments?: string | Record<string, unknown>;
  };
}

export interface FreeAIChatResponse {
  choices?: Array<{
    message?: {
      content?: string;
      tool_calls?: OpenAIToolCall[];
    };
  }>;
}

export function getFreeAIConfig(): {
  apiKey: string;
  baseUrl: string;
  model: string;
} | null {
  const apiKey = process.env.FREEAI_API_KEY;
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: process.env.FREEAI_BASE_URL || DEFAULT_FREEAI_BASE_URL,
    model: process.env.FREEAI_MODEL || DEFAULT_FREEAI_MODEL,
  };
}

/**
 * Non-streaming OpenAI-compatible completion call for tool routing,
 * chat summaries, and background memory extraction.
 */
export async function freeAiChatCompletion({
  messages,
  model,
  temperature = 0,
  maxTokens = 256,
  tools,
  toolChoice,
  reasoningEffort,
  reasoning,
  responseFormat,
  timeoutMs = 10_000,
}: {
  messages: OpenAIMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  tools?: OpenAIToolDefinition[];
  toolChoice?: "auto" | "none";
  reasoningEffort?: "none" | "low" | "medium" | "high";
  reasoning?: {
    enabled?: boolean;
    effort?: "low" | "medium" | "high";
    max_tokens?: number;
  };
  responseFormat?: { type: "json_object" };
  timeoutMs?: number;
}): Promise<{ ok: true; data: FreeAIChatResponse } | { ok: false; status?: number }> {
  const cfg = getFreeAIConfig();
  if (!cfg) return { ok: false };

  const body: Record<string, unknown> = {
    model: model || cfg.model,
    stream: false,
    temperature,
    max_tokens: maxTokens,
    messages,
  };
  if (tools && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = toolChoice ?? "auto";
  }
  if (reasoningEffort) body.reasoning_effort = reasoningEffort;
  if (reasoning) body.reasoning = reasoning;
  if (responseFormat) body.response_format = responseFormat;

  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    return { ok: false, status: res.status };
  }

  const data = (await res.json()) as FreeAIChatResponse;
  return { ok: true, data };
}

/**
 * Streaming completion with automatic fallback to alternate free models
 * on transient upstream errors (429 / 502 / 503 / 504).
 */
export async function freeAiChatStreamWithFallback({
  baseUrl,
  apiKey,
  preferredModel,
  messages,
  signal,
}: {
  baseUrl: string;
  apiKey: string;
  preferredModel: string;
  messages: OpenAIMessage[];
  signal: AbortSignal;
}): Promise<{ response: Response; usedModel: string }> {
  const candidates = [
    preferredModel,
    ...FREEAI_MODELS.map((m) => m.id).filter((id) => id !== preferredModel),
  ];

  let lastStatus = 502;
  let lastErrorText = "Upstream AI service unavailable.";

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, stream: true, messages }),
      signal,
    });

    if (response.ok) {
      if (i > 0) {
        logger.info("Fell back to alternate FreeAI model", {
          preferredModel,
          usedModel: model,
        });
      }
      return { response, usedModel: model };
    }

    lastStatus = response.status;
    lastErrorText = await response.text();

    if (!RETRYABLE_STATUSES.has(response.status)) break;

    logger.warn("FreeAI model busy, trying fallback", {
      model,
      status: response.status,
    });
  }

  throw new ExternalServiceError(
    `FreeAI API error (${lastStatus}): ${lastErrorText}`,
    lastStatus
  );
}
