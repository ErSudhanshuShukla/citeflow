import { describe, expect, it } from "vitest";
import {
  computeTextStats,
  extractPublicUrl,
  htmlToPlainText,
  isSafePublicUrl,
  tryConvertUnit,
  tryRunDevUtility,
} from "@/lib/agent/helpers/utility";

describe("utilityTools", () => {
  it("converts length, weight, temperature, and data units accurately", () => {
    expect(tryConvertUnit("10 km to miles")?.result).toBeCloseTo(6.21371, 4);
    expect(tryConvertUnit("0 c to f")?.result).toBe(32);
    expect(tryConvertUnit("1 kg in lbs")?.result).toBeCloseTo(2.20462, 4);
    expect(tryConvertUnit("2048 mb to gb")?.result).toBe(2);
    expect(tryConvertUnit("hello world")).toBeNull();
  });

  it("computes accurate text statistics", () => {
    const stats = computeTextStats("Hello world. CiteFlow is fast!");
    expect(stats.words).toBe(5);
    expect(stats.sentences).toBe(2);
    expect(stats.characters).toBe(30);
  });

  it("runs dev utilities safely (UUID, Base64, JSON)", () => {
    const uuid = tryRunDevUtility("generate uuid");
    expect(uuid?.output).toMatch(/^[0-9a-f-]{36}$/i);
    expect(tryRunDevUtility("What is a UUID?")).toBeNull();
    expect(
      tryRunDevUtility("How do I store UUIDs in MongoDB?")
    ).toBeNull();

    expect(tryRunDevUtility("base64 encode hello")?.output).toBe("aGVsbG8=");
    expect(tryRunDevUtility("base64 decode aGVsbG8=")?.output).toBe("hello");
    expect(tryRunDevUtility('validate json {"a":1}')?.detail).toBe(
      "Valid JSON"
    );
    expect(tryRunDevUtility("validate json {bad}")?.detail).toBe(
      "Invalid JSON"
    );
  });

  it("blocks private/localhost URLs (SSRF protection) and strips HTML", () => {
    expect(isSafePublicUrl("https://example.com/docs")).toBe(true);
    expect(isSafePublicUrl("http://localhost:3000")).toBe(false);
    expect(isSafePublicUrl("http://127.0.0.1/admin")).toBe(false);
    expect(isSafePublicUrl("http://192.168.1.1")).toBe(false);
    expect(isSafePublicUrl("http://169.254.169.254/latest")).toBe(false);
    expect(isSafePublicUrl("http://[::ffff:127.0.0.1]")).toBe(false);
    expect(isSafePublicUrl("http://[fe80::1]")).toBe(false);
    expect(isSafePublicUrl("http://100.64.0.1")).toBe(false);
    expect(isSafePublicUrl("http://224.0.0.1")).toBe(false);
    expect(isSafePublicUrl("http://[2002:7f00:0001::]")).toBe(false);
    expect(isSafePublicUrl("http://user:pass@example.com")).toBe(false);
    expect(isSafePublicUrl("http://localhost./")).toBe(false);
    expect(extractPublicUrl("Summarize https://example.com/page.")).toBe(
      "https://example.com/page"
    );
    expect(
      htmlToPlainText("<script>alert(1)</script><h1>Title</h1><p>Hi &amp; bye</p>")
    ).toBe("Title Hi & bye");
  });
});
