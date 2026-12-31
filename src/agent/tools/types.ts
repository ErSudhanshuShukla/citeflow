import type { RetrievedChunk } from "@/lib/ai/rag";

export interface ToolParamSchema {
  type: "OBJECT";
  properties: Record<
    string,
    {
      type: "STRING" | "NUMBER" | "BOOLEAN";
      description: string;
    }
  >;
  required?: string[];
}

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface ToolContext {
  query: string;
  userId: string;
  temporary: boolean;
  activeChatId?: string | null;
  args?: Record<string, unknown>;
}

export interface ToolResult {
  name: string;
  label: string;
  detail: string;
  contextBlock: string;
  chunks?: RetrievedChunk[];
}

export interface AgentTool {
  name: string;
  label: string;
  description: string;
  parameters: ToolParamSchema;
  execute: (ctx: ToolContext) => Promise<ToolResult | null>;
}
