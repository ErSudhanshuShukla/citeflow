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

  it("fails safe to zero tools after max 2 retries on 429", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response("rate limited", { status: 429 }))
      );
    vi.stubGlobal("fetch", fetchMock);

    const decision = await routeToolsWithLLM("weather in Mumbai", {
      temporary: false,
    });
    expect(decision).toEqual({
      toolCalls: [],
      includeOwnerInfo: false,
      includeCapabilities: false,
    });
    // 1 initial attempt + 2 fallback retries
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("retries with next FREEAI_MODELS on 429/503 and uses FREEAI_ROUTER_MODEL first", async () => {
    process.env.FREEAI_ROUTER_MODEL = "auto/reasoning:free";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("busy", { status: 429 }))
      .mockResolvedValueOnce(new Response("unavailable", { status: 503 }))
      .mockResolvedValueOnce(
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
                        arguments: JSON.stringify({ location: "Pune" }),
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

    const decision = await routeToolsWithLLM("weather in Pune", {
      temporary: false,
    });
    expect(decision.toolCalls).toEqual([
      { name: "weather", args: { location: "Pune" } },
    ]);
    const triedModels = fetchMock.mock.calls.map(
      (call) => JSON.parse(String((call[1] as RequestInit).body)).model
    );
    expect(triedModels).toEqual([
      "auto/reasoning:free",
      "auto/chat:free",
      "auto/coding:free",
    ]);
  });

  it("retries on timeout and does not retry on non-retryable 400", async () => {
    const timeoutMock = vi
      .fn()
      .mockRejectedValueOnce(new DOMException("Timed out", "TimeoutError"))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ message: { tool_calls: [] } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
    vi.stubGlobal("fetch", timeoutMock);

    const res1 = await routeToolsWithLLM("hello", { temporary: false });
    expect(res1.toolCalls).toEqual([]);
    expect(timeoutMock).toHaveBeenCalledTimes(2);

    const badReqMock = vi
      .fn()
      .mockResolvedValue(new Response("bad request", { status: 400 }));
    vi.stubGlobal("fetch", badReqMock);

    const res2 = await routeToolsWithLLM("hello", { temporary: false });
    expect(res2.toolCalls).toEqual([]);
    expect(badReqMock).toHaveBeenCalledTimes(1);
  });

  it("passes saved memories only in non-temporary mode", async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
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
                        arguments: JSON.stringify({ location: "Lucknow" }),
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    await routeToolsWithLLM("weather in my city", {
      temporary: false,
      memories: ["Lives in Lucknow"],
    });
    const normalSys = JSON.parse(
      String((fetchMock.mock.calls[0][1] as RequestInit).body)
    ).messages[0].content as string;
    expect(normalSys).toContain("Lives in Lucknow");

    await routeToolsWithLLM("weather in my city", {
      temporary: true,
      memories: ["Lives in Lucknow"],
    });
    const tempSys = JSON.parse(
      String((fetchMock.mock.calls[1][1] as RequestInit).body)
    ).messages[0].content as string;
    expect(tempSys).not.toContain("Lives in Lucknow");
  });
});
