// Central tool registry — one file per tool for clean production maintainability.
// Adding a new tool: create ./<toolName>.ts and append it to TOOL_REGISTRY below.
// LangGraph, the live AgentSteps UI, and the system prompt pick it up automatically.

export {
  isExplicitKnowledgeQuery,
  runKnowledgeSearch,
} from "@/lib/agent/tools/searchKnowledge";
export type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";

import { calculatorTool } from "@/lib/agent/tools/calculator";
import { dateTimeTool } from "@/lib/agent/tools/currentDateTime";
import { devUtilityTool } from "@/lib/agent/tools/devUtils";
import { dictionaryTool } from "@/lib/agent/tools/dictionary";
import { githubRepoTool } from "@/lib/agent/tools/githubRepo";
import { newsTool } from "@/lib/agent/tools/news";
import { knowledgeSearchTool } from "@/lib/agent/tools/searchKnowledge";
import { searchPastChatsTool } from "@/lib/agent/tools/searchPastChats";
import { textStatsTool } from "@/lib/agent/tools/textStats";
import { timezoneTool } from "@/lib/agent/tools/timezone";
import type { AgentTool } from "@/lib/agent/tools/types";
import { unitConverterTool } from "@/lib/agent/tools/unitConverter";
import { weatherTool } from "@/lib/agent/tools/weather";
import { webFetchTool } from "@/lib/agent/tools/webFetch";
import { webSearchTool } from "@/lib/agent/tools/webSearch";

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
