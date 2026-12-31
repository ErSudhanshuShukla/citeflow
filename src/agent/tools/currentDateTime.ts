import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolResult } from "@/agent/tools/types";

/**
 * Current Date & Time Tool — provides live IST & UTC date, day, and time.
 */
export const dateTimeTool: AgentTool = {
  name: "current_datetime",
  label: "Checking date & time",
  description:
    "Provides the current live date, day, and time in IST and UTC. Call for 'what date is it', 'today's date', 'current time', 'aaj ki date/tarikh', or 'abhi kya time hua hai'.",
  parameters: {
    type: "OBJECT",
    properties: {},
  },
  execute: traceable(
    async (): Promise<ToolResult> => {
      const now = new Date();
      const ist = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Kolkata",
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZoneName: "short",
      }).format(now);
      const utc = new Intl.DateTimeFormat("en-US", {
        timeZone: "UTC",
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZoneName: "short",
      }).format(now);

      return {
        name: "current_datetime",
        label: "Checked date & time",
        detail: `${ist} · UTC`,
        contextBlock: `Current date and time:\n- IST (Asia/Kolkata): ${ist}\n- UTC: ${utc}`,
      };
    },
    { name: "tool:current_datetime", run_type: "tool" }
  ),
};
