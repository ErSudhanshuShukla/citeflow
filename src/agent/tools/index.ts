// Central tool registry — one file per tool for clean production maintainability.
// Adding a new tool: create ./<toolName>.ts and append it to TOOL_REGISTRY below.
// LangGraph, the live AgentSteps UI, and the system prompt pick it up automatically.

export { runKnowledgeSearch } from "@/agent/tools/searchKnowledge";
export type {
  AgentTool,
  ToolCall,
  ToolContext,
  ToolParamSchema,
  ToolResult,
} from "@/agent/tools/types";

import { calculatorTool } from "@/agent/tools/calculator";
import { dateTimeTool } from "@/agent/tools/currentDateTime";
import { devUtilityTool } from "@/agent/tools/devUtils";
import { dictionaryTool } from "@/agent/tools/dictionary";
import { githubRepoTool } from "@/agent/tools/githubRepo";
import { newsTool } from "@/agent/tools/news";
import { knowledgeSearchTool } from "@/agent/tools/searchKnowledge";
import { searchPastChatsTool } from "@/agent/tools/searchPastChats";
import { textStatsTool } from "@/agent/tools/textStats";
import { timezoneTool } from "@/agent/tools/timezone";
import type { AgentTool } from "@/agent/tools/types";
import { unitConverterTool } from "@/agent/tools/unitConverter";
import { weatherTool } from "@/agent/tools/weather";
import { webFetchTool } from "@/agent/tools/webFetch";
import { webSearchTool } from "@/agent/tools/webSearch";

export const TOOL_REGISTRY: AgentTool[] = [
  calculatorTool,
  unitConverterTool,
  textStatsTool,
  devUtilityTool,
  timezoneTool,
  dictionaryTool,
  githubRepoTool,
  weatherTool,
  newsTool,
  webSearchTool,
  webFetchTool,
  dateTimeTool,
  searchPastChatsTool,
  knowledgeSearchTool,
];
