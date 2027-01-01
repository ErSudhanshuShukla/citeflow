/**
 * Tiered Rate Limiting & Demo Quotas (Upstash Redis with in-memory fallback):
 * - Burst limit: 8 requests / minute per user
 * - Daily quota: 25 messages / UTC day per user
 * - Document cap: 5 saved Knowledge docs per user
 */
import crypto from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { AppError } from "@/lib/core/errors";
import { logger } from "@/lib/core/logger";

export const BURST_WINDOW_MS = 60_000;
export const BURST_MAX_REQUESTS = 8;
export const DAILY_MESSAGE_LIMIT = 25;
export const MAX_DOCUMENTS_PER_USER = 5;

// Exempts owner/admin email(s) listed in comma-separated ADMIN_EMAIL env var.
export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const configured = process.env.ADMIN_EMAIL;
  if (!configured) return false;
  const normalized = email.trim().toLowerCase();
  const allowed = configured
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(normalized);
}

export class RateLimitError extends AppError {
  constructor(
    public readonly retryAfterSeconds: number,
    message = `Too many requests. Please wait ${retryAfterSeconds}s and try again.`
  ) {
    super(message, 429, "RATE_LIMITED");
  }
}

export interface DailyUsage {
  used: number;
  limit: number;
  remaining: number;
  resetInSeconds: number;
}

let upstashRedis: Redis | null | undefined;
let upstashLimiter: Ratelimit | null | undefined;
const MAX_LOCAL_KEYS = 5_000;
const localWindowLog = new Map<string, number[]>();
const localDailyCounts = new Map<string, number>();

function pruneMapIfFull<V>(map: Map<string, V>) {
  if (map.size < MAX_LOCAL_KEYS) return;
  const oldestKey = map.keys().next().value;
  if (oldestKey !== undefined) map.delete(oldestKey);
}

function getUpstashRedis(): Redis | null {
  if (upstashRedis !== undefined) return upstashRedis;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    if (process.env.NODE_ENV === "production") {
      logger.warn(
        "UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN is missing in production; falling back to in-memory rate limiting."
      );
    }
    upstashRedis = null;
    return null;
  }
  upstashRedis = new Redis({ url, token });
  return upstashRedis;
}

function getUpstashLimiter(): Ratelimit | null {
  if (upstashLimiter !== undefined) return upstashLimiter;
  const redis = getUpstashRedis();
  if (!redis) {
    upstashLimiter = null;
    return null;
  }

  upstashLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(BURST_MAX_REQUESTS, "1 m"),
    prefix: "citeflow:ratelimit",
  });
  return upstashLimiter;
}

/**
 * Derives a stable, privacy-safe quota identifier from email (fallback: userId).
 * Prevents resetting daily/burst limits by deleting and recreating an account.
 */
export function getQuotaKey(
  email?: string | null,
  fallbackUserId?: string
): string {
  const source = email?.trim().toLowerCase() || fallbackUserId || "anonymous";
  return crypto.createHash("sha256").update(source).digest("hex").slice(0, 24);
}

function getUtcDayKey(quotaKey: string): string {
  const day = new Date().toISOString().slice(0, 10);
  return `citeflow:daily:${day}:${quotaKey}`;
}

function secondsUntilUtcMidnight(): number {
  const now = new Date();
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1
  );
  return Math.max(1, Math.ceil((nextMidnight - now.getTime()) / 1000));
}

function checkLocalLimit(key: string) {
  const now = Date.now();
  const windowStart = now - BURST_WINDOW_MS;
  const recent = (localWindowLog.get(key) ?? []).filter(
    (ts) => ts > windowStart
  );

  if (recent.length >= BURST_MAX_REQUESTS) {
    const retryAfter = Math.max(
      1,
      Math.ceil((recent[0] + BURST_WINDOW_MS - now) / 1000)
    );
    throw new RateLimitError(retryAfter);
  }

  recent.push(now);
  pruneMapIfFull(localWindowLog);
  localWindowLog.set(key, recent);
}

// Distributed Upstash Redis burst limiter (8 req / min, falls back to in-memory)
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
    logger.warn("Upstash rate limit unavailable, using local fallback", {
      error: err,
    });
    checkLocalLimit(key);
  }
}

export async function getDailyUsage(userId: string): Promise<DailyUsage> {
  const key = getUtcDayKey(userId);
  const resetInSeconds = secondsUntilUtcMidnight();
  const redis = getUpstashRedis();
  let used = localDailyCounts.get(key) ?? 0;

  if (redis) {
    try {
      const raw = await redis.get<number>(key);
      used = typeof raw === "number" ? raw : Number(raw ?? 0) || 0;
    } catch (err) {
      logger.warn("Upstash daily usage read failed, using local fallback", {
        error: err,
      });
    }
  }

  return {
    used,
    limit: DAILY_MESSAGE_LIMIT,
    remaining: Math.max(0, DAILY_MESSAGE_LIMIT - used),
    resetInSeconds,
  };
}

export async function consumeDailyQuota(userId: string): Promise<DailyUsage> {
  const key = getUtcDayKey(userId);
  const resetInSeconds = secondsUntilUtcMidnight();
  const redis = getUpstashRedis();
  let used: number;

  if (redis) {
    try {
      used = await redis.incr(key);
      if (used === 1) {
        await redis.expire(key, resetInSeconds + 60);
      }
    } catch (err) {
      logger.warn("Upstash daily quota failed, using local fallback", {
        error: err,
      });
      used = (localDailyCounts.get(key) ?? 0) + 1;
      pruneMapIfFull(localDailyCounts);
      localDailyCounts.set(key, used);
    }
  } else {
    used = (localDailyCounts.get(key) ?? 0) + 1;
    pruneMapIfFull(localDailyCounts);
    localDailyCounts.set(key, used);
  }

  if (used > DAILY_MESSAGE_LIMIT) {
    throw new RateLimitError(
      resetInSeconds,
      `Daily limit reached (${DAILY_MESSAGE_LIMIT} messages/day). Please try again tomorrow.`
    );
  }

  return {
    used,
    limit: DAILY_MESSAGE_LIMIT,
    remaining: Math.max(0, DAILY_MESSAGE_LIMIT - used),
    resetInSeconds,
  };
}
