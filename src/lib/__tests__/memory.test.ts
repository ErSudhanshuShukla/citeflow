import { describe, expect, it } from "vitest";
import {
  buildMemorySystemContext,
  extractMemoryCandidates,
} from "@/lib/memory";

describe("user memory helpers", () => {
  it("extracts explicit memory facts and preferences", () => {
    expect(extractMemoryCandidates("Remember that I prefer TypeScript")).toEqual(
      ["I prefer TypeScript"]
    );
    expect(
      extractMemoryCandidates("Please always answer in Hinglish.")
    ).toEqual(["always answer in Hinglish"]);
    expect(extractMemoryCandidates("My name is Sudhanshu")).toEqual([
      "My name is Sudhanshu",
    ]);
  });

  it("ignores normal questions and redacted messages", () => {
    expect(extractMemoryCandidates("How does React Server work?")).toEqual([]);
    expect(
      extractMemoryCandidates("Remember my email is [REDACTED_EMAIL]")
    ).toEqual([]);
  });

  it("formats saved memories into a clean system context block", () => {
    expect(buildMemorySystemContext([])).toBe("");
    expect(buildMemorySystemContext(["I prefer TypeScript"])).toContain(
      "- I prefer TypeScript"
    );
  });
});
