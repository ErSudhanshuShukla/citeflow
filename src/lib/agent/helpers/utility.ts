// Pure, deterministic utility helpers powering CiteFlow's built-in agent tools.
// All functions are safe (no eval, no private-network SSRF).

export interface ConversionResult {
  value: number;
  from: string;
  to: string;
  result: number;
  formatted: string;
}

const LENGTH_TO_METERS: Record<string, number> = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
  meter: 1,
  meters: 1,
  km: 1000,
  kilometer: 1000,
  kilometers: 1000,
  in: 0.0254,
  inch: 0.0254,
  inches: 0.0254,
  ft: 0.3048,
  foot: 0.3048,
  feet: 0.3048,
  mi: 1609.344,
  mile: 1609.344,
  miles: 1609.344,
};

const WEIGHT_TO_KG: Record<string, number> = {
  mg: 0.000001,
  g: 0.001,
  gram: 0.001,
  grams: 0.001,
  kg: 1,
  kilogram: 1,
  kilograms: 1,
  oz: 0.028349523125,
  ounce: 0.028349523125,
  ounces: 0.028349523125,
  lb: 0.45359237,
  lbs: 0.45359237,
  pound: 0.45359237,
  pounds: 0.45359237,
};

const DATA_TO_BYTES: Record<string, number> = {
  b: 1,
  byte: 1,
  bytes: 1,
  kb: 1024,
  mb: 1024 ** 2,
  gb: 1024 ** 3,
  tb: 1024 ** 4,
};

const TEMP_ALIAS: Record<string, "c" | "f" | "k"> = {
  c: "c",
  celsius: "c",
  f: "f",
  fahrenheit: "f",
  k: "k",
  kelvin: "k",
};

function roundClean(num: number): number {
  return Number(num.toPrecision(6));
}

function convertTemp(value: number, from: "c" | "f" | "k", to: "c" | "f" | "k") {
  let celsius = value;
  if (from === "f") celsius = ((value - 32) * 5) / 9;
  else if (from === "k") celsius = value - 273.15;

  if (to === "c") return celsius;
  if (to === "f") return (celsius * 9) / 5 + 32;
  return celsius + 273.15;
}

export function tryConvertUnit(query: string): ConversionResult | null {
  const match = query.match(
    /(-?\d+(?:\.\d+)?)\s*([a-zA-Z]+)\s+(?:to|in|into)\s+([a-zA-Z]+)/i
  );
  if (!match) return null;

  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;

  const from = match[2].toLowerCase();
  const to = match[3].toLowerCase();

  if (from in TEMP_ALIAS && to in TEMP_ALIAS) {
    const result = roundClean(convertTemp(value, TEMP_ALIAS[from], TEMP_ALIAS[to]));
    return {
      value,
      from: TEMP_ALIAS[from].toUpperCase(),
      to: TEMP_ALIAS[to].toUpperCase(),
      result,
      formatted: `${value} ${TEMP_ALIAS[from].toUpperCase()} = ${result} ${TEMP_ALIAS[to].toUpperCase()}`,
    };
  }

  for (const table of [LENGTH_TO_METERS, WEIGHT_TO_KG, DATA_TO_BYTES]) {
    if (from in table && to in table) {
      const result = roundClean((value * table[from]) / table[to]);
      return {
        value,
        from,
        to,
        result,
        formatted: `${value} ${from} = ${result} ${to}`,
      };
    }
  }

  return null;
}

export interface TextStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  readingTimeSec: number;
}

export function computeTextStats(text: string): TextStats {
  const clean = text.trim();
  const words = clean ? clean.split(/\s+/).length : 0;
  const characters = clean.length;
  const charactersNoSpaces = clean.replace(/\s+/g, "").length;
  const sentences = clean
    ? clean.split(/[.!?]+/).filter((s) => s.trim().length > 0).length
    : 0;
  const readingTimeSec = Math.max(1, Math.round((words / 200) * 60));

  return {
    words,
    characters,
    charactersNoSpaces,
    sentences,
    readingTimeSec,
  };
}

export function extractTextForStats(query: string): string | null {
  const match = query.match(
    /(?:count (?:words?|chars?|characters?)|word count|text stats)(?:\s+(?:in|of|for))?\s*[:\-]?\s*["'`]?([\s\S]{3,})["'`]?$/i
  );
  if (!match) return null;
  return match[1].replace(/["'`]+$/, "").trim() || null;
}

export interface DevUtilityResult {
  action: string;
  detail: string;
  output: string;
}

export function tryRunDevUtility(query: string): DevUtilityResult | null {
  const trimmed = query.trim();

  if (
    /\b(?:generate|create|new|make|give me|random)\b.{0,20}\buuid\b|^uuid\s*[?!.]*$/i.test(
      trimmed
    )
  ) {
    const id = crypto.randomUUID();
    return { action: "Generated UUID", detail: id, output: id };
  }

  const encodeMatch = trimmed.match(/\bbase64\s+encode\s+(.+)$/i);
  if (encodeMatch) {
    const encoded = Buffer.from(encodeMatch[1].trim(), "utf8").toString(
      "base64"
    );
    return {
      action: "Base64 encoded",
      detail: `${encoded.slice(0, 40)}${encoded.length > 40 ? "..." : ""}`,
      output: encoded,
    };
  }

  const decodeMatch = trimmed.match(/\bbase64\s+decode\s+([A-Za-z0-9+/=]+)$/i);
  if (decodeMatch) {
    const decoded = Buffer.from(decodeMatch[1].trim(), "base64").toString(
      "utf8"
    );
    return {
      action: "Base64 decoded",
      detail: `${decoded.slice(0, 40)}${decoded.length > 40 ? "..." : ""}`,
      output: decoded,
    };
  }

  const jsonMatch = trimmed.match(/\b(?:format|validate|prettify)\s+json\s+([\s\S]+)$/i);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1].trim());
      const formatted = JSON.stringify(parsed, null, 2);
      return {
        action: "Validated JSON",
        detail: "Valid JSON",
        output: formatted,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Invalid JSON";
      return {
        action: "Validated JSON",
        detail: "Invalid JSON",
        output: `Invalid JSON: ${msg}`,
      };
    }
  }

  return null;
}

export function extractPublicUrl(query: string): string | null {
  const match = query.match(/https?:\/\/[^\s)>\]"']+/i);
  if (!match) return null;
  const candidate = match[0].replace(/[.,;:!?]+$/, "");
  return isSafePublicUrl(candidate) ? candidate : null;
}

// Checks whether a literal IPv4 or IPv6 address belongs to a private/reserved range
export function isPrivateIpAddress(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().replace(/^\[|\]$/g, "");

  // IPv6 loopback, unspecified, link-local, unique-local, discard/CGNAT, 6to4, or IPv4-mapped
  if (ip.includes(":")) {
    if (
      ip === "::1" ||
      ip === "::" ||
      ip.startsWith("fe80:") ||
      ip.startsWith("fc") ||
      ip.startsWith("fd") ||
      ip.startsWith("100:") ||
      ip.startsWith("2002:") ||
      ip.startsWith("::ffff:")
    ) {
      return true;
    }
    return false;
  }

  // IPv4 private/reserved/multicast ranges
  const ipv4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;

  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // Link-local / cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

// Blocks localhost, credentials, private/reserved IPv4 & IPv6 ranges (including IPv4-mapped IPv6)
export function isSafePublicUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }

    // Disallow embedded URL credentials (e.g. http://user:pass@host)
    if (parsed.username || parsed.password) return false;

    const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
    if (
      host === "localhost" ||
      host === "0.0.0.0" ||
      host === "127.0.0.1" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return false;
    }

    if (isPrivateIpAddress(host)) return false;

    return true;
  } catch {
    return false;
  }
}

export function htmlToPlainText(html: string, maxChars = 12_000): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxChars);
}
