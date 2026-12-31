import { describe, expect, it } from "vitest";
import {
  BURST_MAX_REQUESTS,
  DAILY_MESSAGE_LIMIT,
  RateLimitError,
  assertRateLimit,
  consumeDailyQuota,
  getDailyUsage,
  getQuotaKey,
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

  it("keeps the same hashed quota key across account delete/recreate for the same email", () => {
    const first = getQuotaKey("User@Gmail.com", "mongo-id-1");
    const recreated = getQuotaKey("user@gmail.com", "mongo-id-2");
    expect(first).toBe(recreated);
    expect(first).not.toContain("gmail.com");
    expect(getQuotaKey("other@gmail.com", "mongo-id-1")).not.toBe(first);
  });
});
