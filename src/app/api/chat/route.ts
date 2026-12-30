import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  createTextStream,
  resolveOrCreateChat,
  saveAssistantReply,
} from "@/lib/chatStream";
import { OWNER_SYSTEM_INFO, isOwnerQuery } from "@/lib/owner";
import type { ChatMessage } from "@/types/chat";

const DEFAULT_SYSTEM_PROMPT = "You are a helpful, concise assistant.";

// Server-only chat endpoint (keeps FREEAI_API_KEY and system prompt off the client)
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Please sign in with Google to use CiteFlow." },
        { status: 401 }
      );
    }

    const apiKey = process.env.FREEAI_API_KEY;
    const baseUrl =
      process.env.FREEAI_BASE_URL || "https://www.freeai.com/api/v1";

    if (!apiKey) {
      return NextResponse.json(
        { error: "FREEAI_API_KEY is missing in .env.local" },
        { status: 500 }
      );
    }

    const body = (await req.json()) as {
      messages?: ChatMessage[];
      model?: string;
      chatId?: string | null;
      temporary?: boolean;
    };

    const { messages } = body;
    if (!Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: "Messages array is required" },
        { status: 400 }
      );
    }

    const model = body.model || process.env.FREEAI_MODEL || "auto/chat:free";
    const systemContent = isOwnerQuery(messages)
      ? `${DEFAULT_SYSTEM_PROMPT}\n\n${OWNER_SYSTEM_INFO}`
      : DEFAULT_SYSTEM_PROMPT;

    // Temporary chats skip all database writes
    const activeChatId =
      body.temporary === true
        ? null
        : await resolveOrCreateChat({
            chatId: body.chatId,
            userId: session.user.id,
            model,
            latestMessage: messages[messages.length - 1],
          });

    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        stream: true,
        messages: [{ role: "system", content: systemContent }, ...messages],
      }),
      signal: req.signal,
    });

    if (!upstream.ok) {
      const errorText = await upstream.text();
      return NextResponse.json(
        { error: `FreeAI API error (${upstream.status}): ${errorText}` },
        { status: upstream.status }
      );
    }

    const headers: Record<string, string> = {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    };
    if (activeChatId) headers["X-Chat-Id"] = activeChatId;

    const isSSE =
      (upstream.headers.get("content-type") || "").includes(
        "text/event-stream"
      ) && Boolean(upstream.body);

    if (!isSSE || !upstream.body) {
      const data = await upstream.json();
      const reply: string =
        data?.choices?.[0]?.message?.content ?? "No reply received.";
      if (activeChatId) {
        await saveAssistantReply(activeChatId, session.user.id, reply);
      }
      return new Response(reply, { headers });
    }

    const userId = session.user.id;
    const stream = createTextStream({
      upstreamBody: upstream.body,
      signal: req.signal,
      onComplete: async (fullText) => {
        if (activeChatId) await saveAssistantReply(activeChatId, userId, fullText);
      },
    });

    return new Response(stream, { headers });
  } catch (err) {
    if (req.signal.aborted) return new Response(null, { status: 499 });
    console.error("Chat API error:", err);
    return NextResponse.json(
      { error: "Something went wrong on the server." },
      { status: 500 }
    );
  }
}
