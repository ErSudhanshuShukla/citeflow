import { describe, expect, it } from "vitest";
import {
  extractDictionaryWord,
  extractGitHubRepo,
  extractTimezone,
  extractWebSearchQuery,
  formatTimeInZone,
} from "@/lib/agent/helpers/web";

describe("webTools helpers", () => {
  it("extracts and formats timezones", () => {
    expect(extractTimezone("What time is it in Tokyo?")?.zone).toBe(
      "Asia/Tokyo"
    );
    expect(extractTimezone("london time")?.zone).toBe("Europe/London");
    expect(extractTimezone("hello there")).toBeNull();
    expect(formatTimeInZone("UTC", new Date("2026-01-01T12:00:00Z"))).toMatch(
      /UTC/
    );
  });

  it("extracts dictionary lookup words", () => {
    expect(extractDictionaryWord("define ephemeral")).toBe("ephemeral");
    expect(extractDictionaryWord("meaning of resilient?")).toBe("resilient");
    expect(extractDictionaryWord("what does idempotent mean?")).toBe(
      "idempotent"
    );
    expect(extractDictionaryWord("hello")).toBeNull();
  });

  it("extracts GitHub repo slugs from URLs and prompts", () => {
    expect(extractGitHubRepo("Check https://github.com/vercel/next.js")).toBe(
      "vercel/next.js"
    );
    expect(extractGitHubRepo("github stars for facebook/react")).toBe(
      "facebook/react"
    );
    expect(extractGitHubRepo("how are you")).toBeNull();
  });

  it("extracts explicit web search queries", () => {
    expect(extractWebSearchQuery("search Next.js App Router")).toBe(
      "Next.js App Router"
    );
    expect(extractWebSearchQuery("google LangGraph?")).toBe("LangGraph");
    expect(extractWebSearchQuery("tell me a joke")).toBeNull();
  });
});
