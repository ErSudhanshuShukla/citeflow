import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import { extractTimezone, formatTimeInZone } from "@/lib/agent/helpers/web";

/**
 * Timezone Tool — returns the exact current time for major global cities & time zones.
 * Powered by Node's built-in `Intl.DateTimeFormat` (zero network latency).
 */
export const timezoneTool: AgentTool = {
  name: "timezone",
  label: "Checking time zone",
  description:
    "Checks exact current time in cities/zones (IST, UTC, Tokyo, London, NYC, etc.).",
  shouldRun: (ctx) => extractTimezone(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const tz = extractTimezone(ctx.query);
      if (!tz) return null;

      const formatted = formatTimeInZone(tz.zone);

      return {
        name: "timezone",
        label: "Checked time zone",
        detail: `${tz.label}: ${formatted}`,
        contextBlock: `Exact current time in ${tz.label} (${tz.zone}): ${formatted}`,
      };
    },
    { name: "tool:timezone", run_type: "tool" }
  ),
};
