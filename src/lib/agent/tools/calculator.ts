import { traceable } from "langsmith/traceable";
import {
  extractMathExpression,
  safeCalculate,
} from "@/lib/agent/helpers/calculator";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";

/**
 * Calculator Tool — evaluates basic arithmetic safely without `eval()`.
 * Triggered automatically when a prompt contains a valid math expression.
 */
export const calculatorTool: AgentTool = {
  name: "calculator",
  label: "Calculating",
  description: "Evaluates exact arithmetic expressions safely.",
  shouldRun: (ctx) => {
    const expr = extractMathExpression(ctx.query);
    return expr !== null && safeCalculate(expr) !== null;
  },
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const expr = extractMathExpression(ctx.query);
      if (!expr) return null;

      const result = safeCalculate(expr);
      if (result === null) return null;

      return {
        name: "calculator",
        label: "Calculated",
        detail: `${expr} = ${result}`,
        contextBlock: `Exact calculator result:\n${expr} = ${result}\nUse this exact number in your answer.`,
      };
    },
    { name: "tool:calculator", run_type: "tool" }
  ),
};
