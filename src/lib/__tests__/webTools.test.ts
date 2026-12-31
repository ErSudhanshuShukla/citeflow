import { describe, expect, it } from "vitest";
import {
  describeWeatherCode,
  extractDictionaryWord,
  extractGitHubRepo,
  extractNewsQuery,
  extractTimezone,
  extractWeatherLocation,
  extractWebSearchQuery,
  formatTimeInZone,
  parseRssHeadlines,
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
    expect(extractWebSearchQuery("summary of youtube from wikipedia")).toBe(
      "youtube"
    );
    expect(extractWebSearchQuery("React on wikipedia")).toBe("React");
    expect(extractWebSearchQuery("tell me a joke")).toBeNull();
  });

  it("extracts weather locations and decodes WMO codes", () => {
    expect(extractWeatherLocation("What is the weather in Mumbai today?")).toBe(
      "Mumbai"
    );
    expect(
      extractWeatherLocation("What is the weather like in Mumbai?")
    ).toBe("Mumbai");
    expect(extractWeatherLocation("mausam")).toBe("New Delhi");
    expect(extractWeatherLocation("hello")).toBeNull();
    expect(describeWeatherCode(0)).toBe("Clear sky");
    expect(describeWeatherCode(61)).toBe("Rain");
    expect(describeWeatherCode(95)).toBe("Thunderstorm");
  });

  it("extracts news topics and parses RSS headlines", () => {
    expect(extractNewsQuery("latest news in Lucknow")).toBe("Lucknow");
    expect(extractNewsQuery("breaking news")).toBe("India");
    expect(extractNewsQuery("how are you")).toBeNull();

    const xml = `<rss><channel><item><title><![CDATA[AI &amp; Next.js&#x27;s 16 &#8212; Ready]]></title><link>https://example.com</link><pubDate>Thu, 31 Dec 2026</pubDate></item><item><title>Unsafe &apos;link&apos;</title><link>javascript:alert(1)</link></item></channel></rss>`;
    const items = parseRssHeadlines(xml, 5);
    expect(items).toHaveLength(2);
    expect(items[0].title).toBe("AI & Next.js's 16 — Ready");
    expect(items[0].link).toBe("https://example.com");
    expect(items[1].title).toBe("Unsafe 'link'");
    expect(items[1].link).toBe("");
  });
});
