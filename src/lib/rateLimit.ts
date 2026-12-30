import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";

export class RateLimitError extends AppError {
  constructor(public readonly retryAfterSeconds: number) {
    super(
      `Too many requests. Please wait ${retryAfterSeconds}s and try again.`,
      429,
      "RATE_LIMITED"
    );
  }
}

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20;

let upstashLimiter: Ratelimit | null | undefined;
const localWindowLog = new Map<string, number[]>();

// Lazily initialize Upstash only when credentials are configured
function getUpstashLimiter(): Ratelimit | null {
  if (upstashLimiter !== undefined) return upstashLimiter;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    upstashLimiter = null;
    return null;
  }

  upstashLimiter = new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(MAX_REQUESTS, "1 m"),
    prefix: "citeflow:ratelimit",
  });

  return upstashLimiter;
}

function checkLocalLimit(key: string) {
  const now = Date.now();
  const windowStart = now - WINDOW_MS;
  const recent = (localWindowLog.get(key) ?? []).filter(
    (ts) => ts > windowStart
  );

  if (recent.length >= MAX_REQUESTS) {
    const retryAfter = Math.max(
      1,
      Math.ceil((recent[0] + WINDOW_MS - now) / 1000)
    );
    throw new RateLimitError(retryAfter);
  }

  recent.push(now);
  localWindowLog.set(key, recent);
}

// Distributed Upstash Redis rate limiter (falls back cleanly to in-memory for local dev)
export async function assertRateLimit(key: string): Promise<void> {
  const limiter = getUpstashLimiter();
  if (!limiter) {
    checkLocalLimit(key);
    return;
  }

  try {
    const { success, reset } = await limiter.limit(key);
    if (!success) {
      const retryAfter = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
      throw new RateLimitError(retryAfter);
    }
  } catch (err) {
    if (err instanceof RateLimitError) throw err;
    // Fail open to local limiter if Redis is temporarily unreachable
    logger.warn("Upstash rate limit unavailable, using local fallback", {
      error: err,
    });
    checkLocalLimit(key);
  }
}
