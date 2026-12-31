import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/agent/tools/types";
import { formatTimeInZone } from "@/agent/helpers/web";

/**
 * Timezone Tool — returns the exact current time for any valid IANA timezone.
 */
export const timezoneTool: AgentTool = {
  name: "timezone",
  label: "Checking time zone",
  description:
    "Checks the exact current local time in any city or IANA time zone (e.g. 'Asia/Tokyo', 'Asia/Kolkata', 'America/New_York', 'Europe/London'). Call when the user asks what time it is in a specific city/country (e.g. 'Tokyo me kitne baje hain').",
  parameters: {
    type: "OBJECT",
    properties: {
      zone: {
        type: "STRING",
        description: "IANA time zone identifier, e.g. 'Asia/Tokyo'.",
      },
      label: {
        type: "STRING",
        description: "Human-friendly city/zone label, e.g. 'Tokyo'.",
      },
    },
    required: ["zone"],
  },
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const zone =
        typeof ctx.args?.zone === "string" ? ctx.args.zone.trim() : "";
      const label =
        typeof ctx.args?.label === "string" && ctx.args.label.trim()
          ? ctx.args.label.trim()
          : zone;
      if (!zone) return null;

      try {
        const formatted = formatTimeInZone(zone);
        return {
          name: "timezone",
          label: "Checked time zone",
          detail: `${label}: ${formatted}`,
          contextBlock: `Exact current time in ${label} (${zone}): ${formatted}`,
        };
      } catch {
        return null;
      }
    },
    { name: "tool:timezone", run_type: "tool" }
  ),
};
