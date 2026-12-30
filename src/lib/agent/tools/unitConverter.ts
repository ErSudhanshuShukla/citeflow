import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import { tryConvertUnit } from "@/lib/agent/helpers/utility";

/**
 * Unit Converter Tool — converts length, weight, temperature, and data sizes.
 * Examples: "10 km to miles", "72 f to c", "2048 mb to gb".
 */
export const unitConverterTool: AgentTool = {
  name: "unit_converter",
  label: "Converting units",
  description: "Converts length, weight, temperature, and data size units.",
  shouldRun: (ctx) => tryConvertUnit(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const conversion = tryConvertUnit(ctx.query);
      if (!conversion) return null;

      return {
        name: "unit_converter",
        label: "Converted units",
        detail: conversion.formatted,
        contextBlock: `Exact unit conversion result:\n${conversion.formatted}\nUse this exact value in your answer.`,
      };
    },
    { name: "tool:unit_converter", run_type: "tool" }
  ),
};
