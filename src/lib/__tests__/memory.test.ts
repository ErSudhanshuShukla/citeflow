import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildMemorySystemContext,
  extractMemoriesWithLLM,
} from "@/lib/ai/memory";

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

  it("formats saved memories into a clean system context block", () => {
    expect(buildMemorySystemContext([])).toBe("");
    expect(buildMemorySystemContext(["I prefer TypeScript"])).toContain(
      "- I prefer TypeScript"
    );
  });
});
