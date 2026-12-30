import type { RetrievedChunk } from "@/lib/rag";

export interface ToolContext {
  query: string;
  userId: string;
  temporary: boolean;
  activeChatId?: string | null;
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
  shouldRun: (ctx: ToolContext) => boolean;
  execute: (ctx: ToolContext) => Promise<ToolResult | null>;
}
