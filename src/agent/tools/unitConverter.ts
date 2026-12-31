import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/agent/tools/types";
import { tryConvertUnit } from "@/agent/helpers/utility";

/**
 * Unit Converter Tool — converts length, weight, temperature, and data sizes.
 */
export const unitConverterTool: AgentTool = {
  name: "unit_converter",
  label: "Converting units",
  description:
    "Converts length (mm/cm/m/km/in/ft/mi), weight (mg/g/kg/oz/lb), temperature (C/F/K), and data sizes (B/KB/MB/GB/TB). Call for concrete conversions (e.g. '10 km to miles', '100 F to C', '5 GB in MB').",
  parameters: {
    type: "OBJECT",
    properties: {
      value: { type: "NUMBER", description: "Numeric value to convert." },
      from: { type: "STRING", description: "Source unit, e.g. 'km', 'c', 'mb'." },
      to: { type: "STRING", description: "Target unit, e.g. 'miles', 'f', 'gb'." },
    },
    required: ["value", "from", "to"],
  },
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const value = ctx.args?.value;
      const from = typeof ctx.args?.from === "string" ? ctx.args.from : "";
      const to = typeof ctx.args?.to === "string" ? ctx.args.to : "";
      const expr =
        typeof value === "number" && from && to
          ? `${value} ${from} to ${to}`
          : ctx.query;

      const conversion = tryConvertUnit(expr);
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
