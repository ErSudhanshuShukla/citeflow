import { traceable } from "langsmith/traceable";
import { safeCalculate } from "@/agent/helpers/calculator";
import type { AgentTool, ToolContext, ToolResult } from "@/agent/tools/types";

/**
 * Calculator Tool — evaluates basic arithmetic safely without `eval()`.
 */
export const calculatorTool: AgentTool = {
  name: "calculator",
  label: "Calculating",
  description:
    "Evaluates exact arithmetic expressions (+, -, *, /, %, ^, parentheses) safely. Always call for concrete math calculations (e.g. '42 * (18 + 2)', '15% of 200', '2^10'). Do NOT call for conceptual math explanations.",
  parameters: {
    type: "OBJECT",
    properties: {
      expression: {
        type: "STRING",
        description: "Math expression to evaluate, e.g. '42 * (18 + 2)'.",
      },
    },
    required: ["expression"],
  },
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const expr =
        typeof ctx.args?.expression === "string"
          ? ctx.args.expression.trim()
          : "";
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
