import { describe, expect, it } from "vitest";
import { isOwnerQuery } from "@/lib/owner";

describe("isOwnerQuery", () => {
  it("returns true for owner/creator/contact questions", () => {
    expect(isOwnerQuery([{ role: "user", content: "Who is the owner?" }])).toBe(
      true
    );
    expect(
      isOwnerQuery([{ role: "user", content: "Who built CiteFlow?" }])
    ).toBe(true);
    expect(
      isOwnerQuery([{ role: "user", content: "Share developer github link" }])
    ).toBe(true);
    expect(
      isOwnerQuery([{ role: "user", content: "What is your portfolio?" }])
    ).toBe(true);
  });

  it("returns false for unrelated everyday questions", () => {
    expect(
      isOwnerQuery([
        { role: "user", content: "Explain Next.js vs React in 3 lines" },
      ])
    ).toBe(false);
    expect(
      isOwnerQuery([{ role: "user", content: "Summarize a topic simply" }])
    ).toBe(false);
    expect(
      isOwnerQuery([{ role: "user", content: "How to build a REST API?" }])
    ).toBe(false);
    expect(
      isOwnerQuery([
        { role: "user", content: "github stars for vercel/next.js" },
      ])
    ).toBe(false);
    expect(
      isOwnerQuery([{ role: "user", content: "Write a cold email" }])
    ).toBe(false);
    expect(isOwnerQuery([])).toBe(false);
  });

  it("checks only the latest user message", () => {
    expect(
      isOwnerQuery([
        { role: "user", content: "Who is the owner?" },
        { role: "assistant", content: "Sudhanshu Shukla" },
        { role: "user", content: "Give me a quick recipe" },
      ])
    ).toBe(false);
  });
});
