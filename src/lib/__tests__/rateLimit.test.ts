import { describe, expect, it } from "vitest";
import { RateLimitError, assertRateLimit } from "@/lib/rateLimit";

describe("assertRateLimit (local fallback)", () => {
  it("allows 20 requests and blocks the 21st with RateLimitError", async () => {
    const userId = `test-user-${Date.now()}`;

    for (let i = 0; i < 20; i++) {
      await expect(assertRateLimit(userId)).resolves.toBeUndefined();
    }

    await expect(assertRateLimit(userId)).rejects.toBeInstanceOf(
      RateLimitError
    );
  });
});
