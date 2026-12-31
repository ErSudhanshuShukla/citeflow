/**
 * Minimal typed JSON fetch helper that surfaces API `{ error }` messages.
 * Automatically sets `Content-Type: application/json` for string bodies while
 * leaving `FormData` headers untouched so the browser sets multipart boundaries.
 */
export async function apiJson<T = Record<string, unknown>>(
  url: string,
  init?: RequestInit,
  fallbackMessage = "Request failed."
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (typeof init?.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || fallbackMessage);
  }
  return data;
}
