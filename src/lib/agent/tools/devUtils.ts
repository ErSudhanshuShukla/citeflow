import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import { tryRunDevUtility } from "@/lib/agent/helpers/utility";

/**
 * Dev Utils Tool — generates UUIDs, encodes/decodes Base64, and validates/formats JSON.
 * Runs locally with zero network calls.
 */
export const devUtilityTool: AgentTool = {
  name: "dev_utils",
  label: "Running utility",
  description:
    "Generates UUIDs, encodes/decodes Base64, validates/formats JSON.",
  shouldRun: (ctx) => tryRunDevUtility(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const result = tryRunDevUtility(ctx.query);
      if (!result) return null;

      return {
        name: "dev_utils",
        label: result.action,
        detail: result.detail,
        contextBlock: `Tool result (${result.action}):\n${result.output}\nPresent this exact output cleanly.`,
      };
    },
    { name: "tool:dev_utils", run_type: "tool" }
  ),
};
