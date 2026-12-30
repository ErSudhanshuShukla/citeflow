import { AppError } from "@/lib/errors";

export class RateLimitError extends AppError {
  constructor(public readonly retryAfterSeconds: number) {
    super(
      `Too many requests. Please wait ${retryAfterSeconds}s and try again.`,
      429,
      "RATE_LIMITED"
    );
  }
}

// Simple in-memory sliding-window limiter (per user ID).
// For multi-instance production deployments, swap this store with Upstash Redis.
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 20;

const requestLog = new Map<string, number[]>();

export function assertRateLimit(key: string) {
  const now = Date.now();
  const windowStart = now - WINDOW_MS;
  const recent = (requestLog.get(key) ?? []).filter((ts) => ts > windowStart);

  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = recent[0];
    const retryAfter = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
    throw new RateLimitError(retryAfter);
  }

  recent.push(now);
  requestLog.set(key, recent);
}
