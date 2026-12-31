import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/agent/tools/types";

/**
 * Dev Utils Tool — generates UUIDs, encodes/decodes Base64, and validates/formats JSON.
 * Runs locally with zero network calls.
 */
export const devUtilityTool: AgentTool = {
  name: "dev_utils",
  label: "Running utility",
  description:
    "Generates a random UUID, encodes or decodes Base64 strings, or validates/formats JSON. Do NOT call for conceptual questions like 'What is a UUID?'.",
  parameters: {
    type: "OBJECT",
    properties: {
      action: {
        type: "STRING",
        description: "One of: 'uuid', 'base64_encode', 'base64_decode', 'format_json'.",
      },
      input: {
        type: "STRING",
        description: "Text or JSON payload (not required for 'uuid').",
      },
    },
    required: ["action"],
  },
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const action =
        typeof ctx.args?.action === "string" ? ctx.args.action : "";
      const input = typeof ctx.args?.input === "string" ? ctx.args.input : "";

      if (action === "uuid") {
        const id = crypto.randomUUID();
        return {
          name: "dev_utils",
          label: "Generated UUID",
          detail: id,
          contextBlock: `Tool result (Generated UUID):\n${id}\nPresent this exact output cleanly.`,
        };
      }

      if (action === "base64_encode" && input) {
        const encoded = Buffer.from(input, "utf8").toString("base64");
        return {
          name: "dev_utils",
          label: "Base64 encoded",
          detail: `${encoded.slice(0, 40)}${encoded.length > 40 ? "..." : ""}`,
          contextBlock: `Tool result (Base64 encoded):\n${encoded}\nPresent this exact output cleanly.`,
        };
      }

      if (action === "base64_decode" && input) {
        const decoded = Buffer.from(input.trim(), "base64").toString("utf8");
        return {
          name: "dev_utils",
          label: "Base64 decoded",
          detail: `${decoded.slice(0, 40)}${decoded.length > 40 ? "..." : ""}`,
          contextBlock: `Tool result (Base64 decoded):\n${decoded}\nPresent this exact output cleanly.`,
        };
      }

      if (action === "format_json" && input) {
        try {
          const formatted = JSON.stringify(JSON.parse(input), null, 2);
          return {
            name: "dev_utils",
            label: "Validated JSON",
            detail: "Valid JSON",
            contextBlock: `Tool result (Validated JSON):\n${formatted}\nPresent this exact output cleanly.`,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Invalid JSON";
          return {
            name: "dev_utils",
            label: "Validated JSON",
            detail: "Invalid JSON",
            contextBlock: `Tool result (Validated JSON):\nInvalid JSON: ${msg}`,
          };
        }
      }

      return null;
    },
    { name: "tool:dev_utils", run_type: "tool" }
  ),
};
