// Pure client-side helpers for parsing `/api/chat` NDJSON streams and quota headers.
import type { AgentStep, SourceCitation } from "@/types/chat";

export interface DailyUsageSnapshot {
  remaining: number;
  limit: number;
}

export type ChatStreamEvent =
  | { type: "meta"; chatId?: string; model?: string; sources?: SourceCitation[] }
  | { type: "step"; step: AgentStep }
  | { type: "token"; text: string }
  | { type: "error"; error: string };

export interface ChatStreamState {
  reply: string;
  steps?: AgentStep[];
  sources?: SourceCitation[];
}

export function parseUsageHeaders(
  headers: Headers
): DailyUsageSnapshot | null | undefined {
  if (headers.get("X-Daily-Unlimited") === "true") return null;
  const remaining = headers.get("X-Daily-Remaining");
  const limit = headers.get("X-Daily-Limit");
  if (remaining !== null && limit !== null) {
    return { remaining: Number(remaining), limit: Number(limit) };
  }
  return undefined;
}

export async function readChatNdjsonStream(
  body: ReadableStream<Uint8Array>,
  callbacks: {
    onChatId?: (chatId: string) => void;
    onUpdate: (state: ChatStreamState) => void;
  }
): Promise<{ reply: string; hadUpdate: boolean }> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let reply = "";
  let steps: AgentStep[] = [];
  let stepsSnapshot: AgentStep[] | undefined;
  let sources: SourceCitation[] | undefined;
  let hadUpdate = false;

  const emitUpdate = () => {
    hadUpdate = true;
    callbacks.onUpdate({ reply, steps: stepsSnapshot, sources });
  };

  const mergeStep = (incoming: AgentStep) => {
    const idx = steps.findIndex((s) => s.id === incoming.id);
    if (idx >= 0) {
      steps = steps.map((s, i) => (i === idx ? incoming : s));
    } else {
      steps = [...steps, incoming];
    }
    // Only allocate a new array when steps change so memo(AgentSteps) holds during token streaming
    stepsSnapshot = steps.length > 0 ? steps : undefined;
  };

  const processLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line) return;

    try {
      const event = JSON.parse(line) as ChatStreamEvent;
      if (event.type === "meta") {
        if (event.chatId) callbacks.onChatId?.(event.chatId);
        if (event.sources && event.sources.length > 0) {
          sources = event.sources;
          emitUpdate();
        }
      } else if (event.type === "step" && event.step) {
        mergeStep(event.step);
        emitUpdate();
      } else if (event.type === "token" && event.text) {
        reply += event.text;
        emitUpdate();
      } else if (event.type === "error" && event.error) {
        throw new Error(event.error);
      }
    } catch (parseErr) {
      if (parseErr instanceof Error && !(parseErr instanceof SyntaxError)) {
        throw parseErr;
      }
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const rawLine of lines) {
        processLine(rawLine);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      processLine(buffer);
    }
  } finally {
    reader.releaseLock();
  }

  return { reply, hadUpdate };
}
