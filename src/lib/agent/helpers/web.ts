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
  const match = query.match(
    /^\s*(?:search(?: the web)?(?: for)?|look up|lookup|google|find info on|web search)\s*[:\-]?\s*(.{3,160})$/i
  );
  return match ? match[1].trim().replace(/[?]+$/, "") : null;
}
