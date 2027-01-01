import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_MEMORIES_PER_USER,
  applyMemoryOps,
  buildMemorySystemContext,
  extractMemoriesWithLLM,
  extractMemoryOpsWithLLM,
} from "@/lib/ai/memory";
import { logger } from "@/lib/core/logger";

const ORIGINAL_ENV = { ...process.env };

describe("user memory helpers (LLM extraction)", () => {
  beforeEach(() => {
    process.env.FREEAI_API_KEY = "test-freeai-key";
    process.env.FREEAI_BASE_URL = "https://freeai.example/v1";
    process.env.FREEAI_MODEL = "auto";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = { ...ORIGINAL_ENV };
  });

  it("extracts natural English and Hinglish memories via FreeAI JSON output", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify([
                    "Prefers short bullet-point answers",
                    "Backend developer",
                    "Prefers short bullet-point answers",
                    "Email is [REDACTED_EMAIL]",
                  ]),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const extracted = await extractMemoriesWithLLM(
      "Main backend dev hoon, mujhe short bullet points pasand hain",
      ["Backend developer"]
    );

    // Deduplicates existing & drops redacted items
    expect(extracted).toEqual(["Prefers short bullet-point answers"]);
  });

  it("skips extraction for redacted messages and short greetings", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(
      await extractMemoriesWithLLM("Remember my email is [REDACTED_EMAIL]")
    ).toEqual([]);
    expect(await extractMemoriesWithLLM("hi")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("logs a warning with status when memory extraction returns non-OK", async () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => logger);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("busy", { status: 503 }))
    );

    const extracted = await extractMemoriesWithLLM(
      "My name is Sudhanshu and I live in Lucknow"
    );
    expect(extracted).toEqual([]);
    expect(warnSpy).toHaveBeenCalledWith(
      "Background LLM memory extraction returned non-OK status",
      { status: 503 }
    );
    warnSpy.mockRestore();
  });

  it("replaces only contradicting memories and never deletes unrelated ones", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify([
                    { action: "replace", replacesIndex: 0, content: "Lives in Pune" },
                    { action: "delete", replacesIndex: 1, content: "Backend developer" },
                    { action: "replace", replacesIndex: 99, content: "Invalid index" },
                  ]),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const existing = ["Lives in Lucknow", "Backend developer"];
    const ops = await extractMemoryOpsWithLLM("I moved to Pune", existing);
    expect(ops).toEqual([
      { action: "replace", replacesIndex: 0, content: "Lives in Pune" },
    ]);

    const { next, changed } = applyMemoryOps(existing, ops, 2);
    expect(changed).toBe(true);
    expect(next).toEqual(["Lives in Pune", "Backend developer"]);

    // At capacity, add is ignored while unrelated memories remain intact
    const capped = applyMemoryOps(
      next,
      [{ action: "add", content: "Likes dark mode" }],
      2
    );
    expect(capped.changed).toBe(false);
    expect(capped.next).toEqual(["Lives in Pune", "Backend developer"]);
  });

  it("enforces MAX_MEMORIES_PER_USER at 20", () => {
    expect(MAX_MEMORIES_PER_USER).toBe(20);
  });

  it("formats saved memories into a clean system context block", () => {
    expect(buildMemorySystemContext([])).toBe("");
    expect(buildMemorySystemContext(["I prefer TypeScript"])).toContain(
      "- I prefer TypeScript"
    );
  });
});
