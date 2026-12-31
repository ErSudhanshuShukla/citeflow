// Helpers for CiteFlow's live lookup & timezone tools (all zero-API-key).

const TIMEZONE_MAP: Record<string, { zone: string; label: string }> = {
  ist: { zone: "Asia/Kolkata", label: "IST (India)" },
  india: { zone: "Asia/Kolkata", label: "IST (India)" },
  delhi: { zone: "Asia/Kolkata", label: "IST (New Delhi)" },
  mumbai: { zone: "Asia/Kolkata", label: "IST (Mumbai)" },
  utc: { zone: "UTC", label: "UTC" },
  gmt: { zone: "UTC", label: "GMT/UTC" },
  est: { zone: "America/New_York", label: "EST/EDT (New York)" },
  "new york": { zone: "America/New_York", label: "New York" },
  nyc: { zone: "America/New_York", label: "New York" },
  pst: { zone: "America/Los_Angeles", label: "PST/PDT (Los Angeles)" },
  "los angeles": { zone: "America/Los_Angeles", label: "Los Angeles" },
  sanfrancisco: { zone: "America/Los_Angeles", label: "San Francisco" },
  "san francisco": { zone: "America/Los_Angeles", label: "San Francisco" },
  london: { zone: "Europe/London", label: "London" },
  uk: { zone: "Europe/London", label: "UK (London)" },
  paris: { zone: "Europe/Paris", label: "Paris" },
  berlin: { zone: "Europe/Berlin", label: "Berlin" },
  dubai: { zone: "Asia/Dubai", label: "Dubai" },
  singapore: { zone: "Asia/Singapore", label: "Singapore" },
  tokyo: { zone: "Asia/Tokyo", label: "Tokyo" },
  japan: { zone: "Asia/Tokyo", label: "Japan (Tokyo)" },
  sydney: { zone: "Australia/Sydney", label: "Sydney" },
  toronto: { zone: "America/Toronto", label: "Toronto" },
};

export function extractTimezone(
  query: string
): { zone: string; label: string } | null {
  const lower = query.toLowerCase();
  if (!/\b(time|clock|baje|timezone)\b/i.test(lower)) return null;

  for (const [key, entry] of Object.entries(TIMEZONE_MAP)) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b(?:in|at|for|of)\\s+${escaped}\\b|\\b${escaped}\\s+time\\b`, "i");
    if (regex.test(lower)) return entry;
  }

  return null;
}

export function formatTimeInZone(zone: string, date = new Date()): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short",
  }).format(date);
}

export function extractDictionaryWord(query: string): string | null {
  const match = query.match(
    /\b(?:define|meaning of|definition of|what does)\s+([a-zA-Z-]{2,30})(?:\s+mean)?\??$/i
  );
  return match ? match[1].toLowerCase() : null;
}

export function extractGitHubRepo(query: string): string | null {
  const urlMatch = query.match(
    /github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/i
  );
  if (urlMatch) {
    return urlMatch[1].replace(/\.git$/i, "").replace(/\/+$/, "");
  }

  if (/\b(github|repo|repository|stars|forks)\b/i.test(query)) {
    const slugMatch = query.match(/\b([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\b/);
    if (slugMatch && !slugMatch[1].includes("http")) return slugMatch[1];
  }

  return null;
}

export function extractWebSearchQuery(query: string): string | null {
  const trimmed = query.trim();

  // Explicit search prefixes: "search X", "google X", "look up X", "wiki X"
  const prefixMatch = trimmed.match(
    /^(?:search(?: the web)?(?: for)?|look up|lookup|google|find info on|web search|wikipedia|wiki)\s*[:\-]?\s*(.{2,160})$/i
  );
  if (prefixMatch?.[1]) {
    return prefixMatch[1].trim().replace(/[?]+$/, "");
  }

  // Natural Wikipedia / web summary phrasing: "summary of YouTube from wikipedia"
  const wikiMatch = trimmed.match(
    /\b(?:summary|overview|info|information|details?|tell me about|about)\s+(?:of|on|for|about)?\s*(.+?)\s+(?:from|on|via)\s+(?:wikipedia|wiki|the web|web)\b/i
  );
  if (wikiMatch?.[1]) {
    return wikiMatch[1].trim().replace(/[?.,!]+$/, "");
  }

  // Trailing Wikipedia phrasing: "YouTube wikipedia summary" / "LangGraph on wikipedia"
  const trailingWiki = trimmed.match(
    /^(.+?)\s+(?:on\s+)?(?:wikipedia|wiki)(?:\s+summary)?[?!.]*$/i
  );
  if (trailingWiki?.[1]) {
    const cleaned = trailingWiki[1]
      .replace(/^(?:summary|overview|info)\s+(?:of|on|for)\s+/i, "")
      .trim();
    if (cleaned.length >= 2) return cleaned;
  }

  return null;
}

export function extractWeatherLocation(query: string): string | null {
  if (!/\b(weather|temperature|forecast|mausam|temp)\b/i.test(query)) {
    return null;
  }

  const inMatch = query.match(
    /\b(?:weather|temperature|forecast|mausam|temp)(?:\s+like)?(?:\s+(?:in|for|at|of))?\s+([a-zA-Z][a-zA-Z\s,.-]{1,40})/i
  );
  if (inMatch?.[1]) {
    const cleaned = inMatch[1]
      .replace(/^(?:like|in|for|at|of|is)\s+/i, "")
      .replace(/\b(today|now|right now|currently|please)\b/gi, "")
      .replace(/[?!.,]+$/, "")
      .trim();
    if (cleaned.length >= 2) return cleaned;
  }

  // Fallback for "weather?" or "aaj ka mausam" with no explicit city
  return "New Delhi";
}

export function describeWeatherCode(code: number): string {
  if (code === 0) return "Clear sky";
  if (code === 1 || code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Foggy";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code >= 85 && code <= 86) return "Snow showers";
  if (code >= 95) return "Thunderstorm";
  return "Unknown conditions";
}

export function extractNewsQuery(query: string): string | null {
  if (!/\b(news|headlines?|khabar|breaking news)\b/i.test(query)) {
    return null;
  }

  const match = query.match(
    /\b(?:news|headlines?|khabar)(?:\s+(?:in|for|from|about|of|on))?\s+([a-zA-Z0-9][a-zA-Z0-9\s,.-]{1,50})/i
  );
  if (match?.[1]) {
    const cleaned = match[1]
      .replace(/\b(today|now|latest|top|please|updates?)\b/gi, "")
      .replace(/[?!.,]+$/, "")
      .trim();
    if (cleaned.length >= 2) return cleaned;
  }

  // Default to India top news when no city/region/topic is specified
  return "India";
}

export interface RssHeadline {
  title: string;
  link: string;
  pubDate: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (full, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    })
    .replace(/&#(\d+);/g, (full, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    });
}

function extractXmlTag(block: string, tagName: string): string {
  const openTag = `<${tagName}>`;
  const closeTag = `</${tagName}>`;
  const lower = block.toLowerCase();
  const start = lower.indexOf(openTag);
  if (start === -1) return "";
  const contentStart = start + openTag.length;
  const end = lower.indexOf(closeTag, contentStart);
  if (end === -1) return "";

  let raw = block.slice(contentStart, end).trim();
  if (raw.startsWith("<![CDATA[") && raw.endsWith("]]>")) {
    raw = raw.slice(9, -3).trim();
  }
  return raw;
}

export function parseRssHeadlines(xml: string, limit = 5): RssHeadline[] {
  const items: RssHeadline[] = [];
  const lower = xml.toLowerCase();
  let cursor = 0;

  while (items.length < limit) {
    const start = lower.indexOf("<item>", cursor);
    if (start === -1) break;
    const end = lower.indexOf("</item>", start + 6);
    if (end === -1) break;

    const block = xml.slice(start + 6, end);
    cursor = end + 7;

    const title = decodeHtmlEntities(extractXmlTag(block, "title")).trim();
    const rawLink = extractXmlTag(block, "link");
    const link =
      rawLink.startsWith("https://") || rawLink.startsWith("http://")
        ? rawLink
        : "";
    const pubDate = extractXmlTag(block, "pubDate");

    if (title) items.push({ title, link, pubDate });
  }

  return items;
}
