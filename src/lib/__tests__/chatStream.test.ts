import { describe, expect, it, vi } from "vitest";
import {
  buildSummaryPromptInput,
  createChatTitle,
  createTextStream,
  replaceMessagesFromIndex,
} from "@/lib/ai/chatStream";

function makeSseStream(chunks: string[], delayMs = 0) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const chunk of chunks) {
        if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe("createChatTitle", () => {
  it("normalizes whitespace and keeps short titles intact", () => {
    expect(createChatTitle("  Hello   world  ")).toBe("Hello world");
  });

  it("falls back to New chat for empty strings", () => {
    expect(createChatTitle("   ")).toBe("New chat");
  });

  it("truncates long prompts to short word-boundary titles with ellipsis", () => {
    const long = "a".repeat(80);
    const title = createChatTitle(long);
    expect(title.endsWith("...")).toBe(true);
    expect(title.length).toBeLessThanOrEqual(35);

    const sentence = "Can you explain how MongoDB Atlas Vector Search works in detail?";
    expect(createChatTitle(sentence)).toBe("Can you explain how MongoDB...");
  });
});

describe("replaceMessagesFromIndex", () => {
  it("truncates from the edited index and clamps out-of-range indexes", () => {
    const existing = [
      { role: "user" as const, content: "Q1" },
      { role: "assistant" as const, content: "A1" },
      { role: "user" as const, content: "Q2" },
      { role: "assistant" as const, content: "A2" },
    ];

    expect(
      replaceMessagesFromIndex(existing, 2, { role: "user", content: "Q2 edited" })
    ).toEqual([
      { role: "user", content: "Q1" },
      { role: "assistant", content: "A1" },
      { role: "user", content: "Q2 edited" },
    ]);

    expect(
      replaceMessagesFromIndex(existing, 0, { role: "user", content: "New Q1" })
    ).toEqual([{ role: "user", content: "New Q1" }]);

    expect(
      replaceMessagesFromIndex(existing, 99, { role: "user", content: "Q3" })
    ).toHaveLength(5);
  });
});

describe("buildSummaryPromptInput", () => {
  it("drops previous summary and uses kept messages when rebuilding after an edit", () => {
    const kept = [
      { role: "user" as const, content: "Kept question" },
      { role: "assistant" as const, content: "Kept answer" },
    ];
    const normal = buildSummaryPromptInput(kept, "Old stale fact", false);
    expect(normal).toContain("Previous summary:\nOld stale fact");

    const rebuilt = buildSummaryPromptInput(kept, "Old stale fact", true);
    expect(rebuilt).not.toContain("Old stale fact");
    expect(rebuilt).toContain("User: Kept question");
    expect(rebuilt).toContain("Assistant: Kept answer");
  });
});

describe("createTextStream", () => {
  it("saves full assistant text on normal completion", async () => {
    const onComplete = vi.fn().mockResolvedValue(undefined);
    const controller = new AbortController();
    const stream = createTextStream({
      upstreamBody: makeSseStream([
        'data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"world"}}]}\n\n',
        "data: [DONE]\n\n",
      ]),
      signal: controller.signal,
      onComplete,
    });

    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let text = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
    }

    expect(text).toBe("Hello world");
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith("Hello world");
  });

  it("skips onComplete when aborted (user hits Stop)", async () => {
    const onComplete = vi.fn().mockResolvedValue(undefined);
    const controller = new AbortController();
    const stream = createTextStream({
      upstreamBody: makeSseStream(
        [
          'data: {"choices":[{"delta":{"content":"Partial "}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"reply"}}]}\n\n',
        ],
        10
      ),
      signal: controller.signal,
      onComplete,
    });

    const reader = stream.getReader();
    await reader.read();
    controller.abort();
    while (!(await reader.read()).done) {
      // Drain until closed
    }

    expect(onComplete).not.toHaveBeenCalled();
  });

  it("skips onComplete when reader is cancelled", async () => {
    const onComplete = vi.fn().mockResolvedValue(undefined);
    const controller = new AbortController();
    const stream = createTextStream({
      upstreamBody: makeSseStream(
        [
          'data: {"choices":[{"delta":{"content":"First "}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"second"}}]}\n\n',
        ],
        10
      ),
      signal: controller.signal,
      onComplete,
    });

    const reader = stream.getReader();
    await reader.read();
    await reader.cancel();

    expect(onComplete).not.toHaveBeenCalled();
  });
});
