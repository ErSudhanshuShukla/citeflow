import { lookup } from "node:dns/promises";
import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/agent/tools/types";
import {
  htmlToPlainText,
  isPrivateIpAddress,
  isSafePublicUrl,
} from "@/agent/helpers/utility";

const MAX_FETCH_CHARS = 12_000;
const MAX_FETCH_BYTES = 2 * 1024 * 1024; // 2 MB cap prevents memory spikes
const FETCH_TIMEOUT_MS = 5000;

async function resolvesOnlyToPublicIps(rawUrl: string): Promise<boolean> {
  try {
    const hostname = new URL(rawUrl).hostname.replace(/^\[|\]$/g, "");
    const records = await lookup(hostname, { all: true, verbatim: true });
    if (records.length === 0) return false;
    return records.every((record) => !isPrivateIpAddress(record.address));
  } catch {
    return false;
  }
}

async function readTextWithCap(res: Response, maxBytes: number): Promise<string | null> {
  const declaredLen = Number(res.headers.get("content-length") || 0);
  if (declaredLen > maxBytes) return null;
  if (!res.body) return (await res.text()).slice(0, maxBytes);

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        const remaining = maxBytes - (total - value.byteLength);
        if (remaining > 0) chunks.push(value.subarray(0, remaining));
        reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Web Fetch Tool — safely fetches and strips readable text from a public HTTP/HTTPS URL.
 * Validates URL syntax, resolved DNS IPs (anti-rebinding), manual redirects, and response size.
 */
export const webFetchTool: AgentTool = {
  name: "web_fetch",
  label: "Reading webpage",
  description:
    "Safely fetches and extracts readable text from a public HTTP/HTTPS URL. Always call whenever the user pastes a specific webpage URL (http:// or https://) and asks to read, inspect, or summarize it.",
  parameters: {
    type: "OBJECT",
    properties: {
      url: {
        type: "STRING",
        description: "Full public http:// or https:// URL to read.",
      },
    },
    required: ["url"],
  },
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const url =
        typeof ctx.args?.url === "string" ? ctx.args.url.trim() : "";
      if (!url || !isSafePublicUrl(url)) return null;
      if (!(await resolvesOnlyToPublicIps(url))) return null;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

      try {
        let targetUrl = url;
        let res = await fetch(targetUrl, {
          signal: controller.signal,
          headers: { "User-Agent": "CiteFlowBot/1.0" },
          redirect: "manual",
        });

        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get("location");
          if (!location) return null;
          const nextUrl = new URL(location, targetUrl).toString();
          if (!isSafePublicUrl(nextUrl)) return null;
          if (!(await resolvesOnlyToPublicIps(nextUrl))) return null;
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

        const raw = await readTextWithCap(res, MAX_FETCH_BYTES);
        if (!raw) return null;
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
