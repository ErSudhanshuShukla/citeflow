import { describe, expect, it } from "vitest";
import {
  parseUsageHeaders,
  readChatNdjsonStream,
  type ChatStreamState,
} from "@/lib/ai/streamClient";

function streamFromChunks(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

describe("streamClient", () => {
  it("parses daily quota and unlimited headers", () => {
    expect(
      parseUsageHeaders(new Headers({ "X-Daily-Unlimited": "true" }))
    ).toBeNull();
    expect(
      parseUsageHeaders(
        new Headers({ "X-Daily-Remaining": "12", "X-Daily-Limit": "25" })
      )
    ).toEqual({ remaining: 12, limit: 25 });
    expect(parseUsageHeaders(new Headers())).toBeUndefined();
  });

  it("parses split NDJSON chunks, preserves steps reference across tokens, and flushes trailing line", async () => {
    const updates: ChatStreamState[] = [];
    let chatId = "";

    const body = streamFromChunks([
      '{"type":"meta","chatId":"c1"}\n{"type":"st',
      'ep","step":{"id":"guard","label":"Checked safety","status":"done"}}\n',
      '{"type":"token","text":"Hello "}\n',
      '{"type":"token","text":"world"}',
    ]);

    const result = await readChatNdjsonStream(body, {
      onChatId: (id) => {
        chatId = id;
      },
      onUpdate: (state) => updates.push(state),
    });

    expect(chatId).toBe("c1");
    expect(result).toEqual({ reply: "Hello world", hadUpdate: true });
    expect(updates).toHaveLength(3);
    // Token updates reuse the exact same steps array reference for memo(AgentSteps)
    expect(updates[1].steps).toBe(updates[2].steps);
  });

  it("throws on NDJSON error events", async () => {
    const body = streamFromChunks([
      '{"type":"error","error":"Service busy"}\n',
    ]);
    await expect(
      readChatNdjsonStream(body, { onUpdate: () => {} })
    ).rejects.toThrow("Service busy");
  });
});
