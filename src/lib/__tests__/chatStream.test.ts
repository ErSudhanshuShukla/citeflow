import { describe, expect, it } from "vitest";
import { createChatTitle } from "@/lib/chatStream";

describe("createChatTitle", () => {
  it("normalizes whitespace and keeps short titles intact", () => {
    expect(createChatTitle("  Hello   world  ")).toBe("Hello world");
  });

  it("falls back to New chat for empty strings", () => {
    expect(createChatTitle("   ")).toBe("New chat");
  });

  it("truncates long prompts to 56 chars with ellipsis", () => {
    const long = "a".repeat(80);
    const title = createChatTitle(long);
    expect(title.endsWith("...")).toBe(true);
    expect(title.length).toBeLessThanOrEqual(59);
  });
});
