import { describe, expect, it } from "vitest";
import {
  BURST_MAX_REQUESTS,
  DAILY_MESSAGE_LIMIT,
  RateLimitError,
  assertRateLimit,
  consumeDailyQuota,
  getDailyUsage,
} from "@/lib/rateLimit";

describe("rateLimit & daily quota (local fallback)", () => {
  it("enforces burst limit per user", async () => {
    const userId = `burst-user-${Date.now()}`;

    for (let i = 0; i < BURST_MAX_REQUESTS; i++) {
      await expect(assertRateLimit(userId)).resolves.toBeUndefined();
    }

    await expect(assertRateLimit(userId)).rejects.toBeInstanceOf(
      RateLimitError
    );
  });

  it("tracks and enforces daily message quota per user", async () => {
    const userId = `daily-user-${Date.now()}`;

    const initial = await getDailyUsage(userId);
    expect(initial.remaining).toBe(DAILY_MESSAGE_LIMIT);

    for (let i = 0; i < DAILY_MESSAGE_LIMIT; i++) {
      const usage = await consumeDailyQuota(userId);
      expect(usage.remaining).toBe(DAILY_MESSAGE_LIMIT - i - 1);
    }

    await expect(consumeDailyQuota(userId)).rejects.toBeInstanceOf(
      RateLimitError
    );
  });
});
