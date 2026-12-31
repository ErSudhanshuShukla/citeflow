import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolResult } from "@/lib/agent/tools/types";

export const DATE_TIME_PATTERN =
  /\b(today('?s)? date|current (date|time)|what (time|day) is it|date today|day today|time now|aaj ki date|kya time)\b/i;

/**
 * Current Date & Time Tool — provides the server's live date, day, and time.
 */
export const dateTimeTool: AgentTool = {
  name: "current_datetime",
  label: "Checking date & time",
  description: "Provides the current server date, day, and time.",
  shouldRun: (ctx) => DATE_TIME_PATTERN.test(ctx.query),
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
