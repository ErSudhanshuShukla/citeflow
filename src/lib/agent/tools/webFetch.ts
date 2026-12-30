import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import {
  extractPublicUrl,
  htmlToPlainText,
  isSafePublicUrl,
} from "@/lib/agent/helpers/utility";

const MAX_FETCH_CHARS = 12_000;
const FETCH_TIMEOUT_MS = 5000;

/**
 * Web Fetch Tool — safely fetches and strips readable text from a public HTTP/HTTPS URL.
 * Uses manual redirects and re-validates the Location header to prevent SSRF bypasses.
 */
export const webFetchTool: AgentTool = {
  name: "web_fetch",
  label: "Reading webpage",
  description: "Safely fetches readable text from a public HTTP/HTTPS URL.",
  shouldRun: (ctx) => extractPublicUrl(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const url = extractPublicUrl(ctx.query);
      if (!url) return null;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

      try {
        let targetUrl = url;
        let res = await fetch(targetUrl, {
          signal: controller.signal,
          headers: { "User-Agent": "CiteFlowBot/1.0" },
          redirect: "manual",
        });

        // Allow at most one validated redirect hop (never follow into private IPs)
        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get("location");
          if (!location) return null;
          const nextUrl = new URL(location, targetUrl).toString();
          if (!isSafePublicUrl(nextUrl)) return null;
          targetUrl = nextUrl;
          res = await fetch(targetUrl, {
            signal: controller.signal,
            headers: { "User-Agent": "CiteFlowBot/1.0" },
            redirect: "manual",
          });
        }

        if (!res.ok) return null;

        const contentType = res.headers.get("content-type") || "";
        if (
          !contentType.includes("text/") &&
          !contentType.includes("application/json")
        ) {
          return null;
        }

        const raw = await res.text();
        const text = contentType.includes("html")
          ? htmlToPlainText(raw, MAX_FETCH_CHARS)
          : raw.slice(0, MAX_FETCH_CHARS);
        if (!text) return null;

        const host = new URL(targetUrl).hostname;
        return {
          name: "web_fetch",
          label: "Read webpage",
          detail: host,
          contextBlock: `Fetched content from ${targetUrl}:\n${text}\nUse this content to answer the user's question accurately.`,
        };
      } finally {
        clearTimeout(timeout);
      }
    },
    { name: "tool:web_fetch", run_type: "tool" }
  ),
};
