import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routeToolsWithLLM } from "@/agent/router";
import { TOOL_REGISTRY } from "@/agent/tools";

const ORIGINAL_ENV = { ...process.env };

describe("LLM tool router (FreeAI OpenAI-compatible function calling)", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.FREEAI_API_KEY = "test-freeai-key";
    process.env.FREEAI_BASE_URL = "https://freeai.example/v1";
    process.env.FREEAI_MODEL = "auto";
    process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/citeflow";
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = { ...ORIGINAL_ENV };
  });

  it("sends TOOL_REGISTRY schemas to FreeAI without requiring Gemini and parses multi-tool calls", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                tool_calls: [
                  {
                    type: "function",
                    function: {
                      name: "weather",
                      arguments: JSON.stringify({ location: "Delhi" }),
                    },
                  },
                  {
                    type: "function",
                    function: {
                      name: "github_repo",
                      arguments: JSON.stringify({ repo: "vercel/next.js" }),
                    },
                  },
                  {
                    type: "function",
                    function: {
                      name: "get_owner_info",
                      arguments: "{}",
                    },
                  },
                  {
                    type: "function",
                    function: {
                      name: "get_capabilities",
                      arguments: "{}",
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const decision = await routeToolsWithLLM(
      "Delhi weather and vercel/next.js stars",
      { temporary: false }
    );

    expect(decision.includeOwnerInfo).toBe(true);
    expect(decision.includeCapabilities).toBe(true);
    expect(decision.toolCalls).toEqual([
      { name: "weather", args: { location: "Delhi" } },
      { name: "github_repo", args: { repo: "vercel/next.js" } },
    ]);

    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://freeai.example/v1/chat/completions"
    );
    const headers = (fetchMock.mock.calls[0][1] as RequestInit)
      .headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer test-freeai-key");

    const body = JSON.parse(
      String((fetchMock.mock.calls[0][1] as RequestInit).body)
    );
    expect(body.model).toBe("auto");
    expect(body.tool_choice).toBe("auto");
    const names = body.tools.map(
      (t: { function: { name: string } }) => t.function.name
    );
    // All 14 registered tools + get_owner_info + get_capabilities
    expect(names).toHaveLength(TOOL_REGISTRY.length + 2);
    expect(names).toContain("get_owner_info");
    expect(names).toContain("get_capabilities");
    expect(names).toContain("search_knowledge");
    expect(names).toContain("search_past_chats");
    expect(body.tools[0].function.parameters.type).toBe("object");
  });

  it("omits memory and knowledge tools in temporary mode", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                tool_calls: [
                  {
                    type: "function",
                    function: {
                      name: "search_knowledge",
                      arguments: JSON.stringify({ query: "secret" }),
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const decision = await routeToolsWithLLM("check my notes", {
      temporary: true,
    });
    expect(decision.toolCalls).toEqual([]);

    const body = JSON.parse(
      String((fetchMock.mock.calls[0][1] as RequestInit).body)
    );
    const names = body.tools.map(
      (t: { function: { name: string } }) => t.function.name
    );
    expect(names).not.toContain("search_knowledge");
    expect(names).not.toContain("search_past_chats");
  });

  it("forwards recent conversation history so follow-ups resolve the right tool", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                tool_calls: [
                  {
                    type: "function",
                    function: {
                      name: "weather",
                      arguments: JSON.stringify({ location: "Ludhiana" }),
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const decision = await routeToolsWithLLM("now tell me for ludhiana", {
      temporary: false,
      history: [
        { role: "user", content: "can you tell me weather of lucknow" },
        { role: "assistant", content: "Lucknow is 14.9°C right now." },
      ],
    });

    expect(decision.toolCalls).toEqual([
      { name: "weather", args: { location: "Ludhiana" } },
    ]);

    const body = JSON.parse(
      String((fetchMock.mock.calls[0][1] as RequestInit).body)
    );
    expect(body.messages).toHaveLength(4); // system + 2 history turns + latest user turn
    expect(body.messages[1].content).toContain("lucknow");
    expect(body.messages[3].content).toBe("now tell me for ludhiana");
  });

  it("fails safe to zero tools on upstream errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("rate limited", { status: 429 }))
    );

    const decision = await routeToolsWithLLM("weather in Mumbai", {
      temporary: false,
    });
    expect(decision).toEqual({
      toolCalls: [],
      includeOwnerInfo: false,
      includeCapabilities: false,
    });
  });
});
