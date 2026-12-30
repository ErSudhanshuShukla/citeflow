import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { UnauthorizedError, handleApiError } from "@/lib/errors";
import { connectDB } from "@/lib/mongodb";
import { createChatSchema, parseOrThrow } from "@/lib/validators";
import Chat from "@/models/Chat";

// GET /api/chats — Lightweight sidebar list (omits full messages payload)
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) throw new UnauthorizedError();

    await connectDB();
    const chats = await Chat.find({ userId: session.user.id })
      .select("_id title model updatedAt isPinned isShared shareId")
      .sort({ isPinned: -1, updatedAt: -1 })
      .limit(50)
      .lean();

    return NextResponse.json({
      chats: chats.map((chat) => ({
        id: chat._id.toString(),
        title: chat.title,
        model: chat.model,
        updatedAt: chat.updatedAt.toISOString(),
        isPinned: Boolean(chat.isPinned),
        isShared: Boolean(chat.isShared),
        shareId: chat.isShared ? (chat.shareId ?? null) : null,
      })),
    });
  } catch (err) {
    return handleApiError(err, { route: "GET /api/chats" });
  }
}

// POST /api/chats — Create a new empty chat for the signed-in user
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) throw new UnauthorizedError();

    const rawBody = await req.json().catch(() => ({}));
    const body = parseOrThrow(createChatSchema, rawBody);
    const title = body.title ?? "New chat";
    const model = body.model ?? process.env.FREEAI_MODEL ?? "auto/chat:free";

    await connectDB();
    const chat = await Chat.create({
      userId: session.user.id,
      title,
      model,
      messages: [],
    });

    return NextResponse.json(
      {
        chat: {
          id: chat._id.toString(),
          title: chat.title,
          model: chat.model,
          updatedAt: chat.updatedAt.toISOString(),
          isPinned: false,
          isShared: false,
          shareId: null,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, { route: "POST /api/chats" });
  }
}

// DELETE /api/chats — Permanently delete all chats owned by the signed-in user
export async function DELETE() {
  try {
    const session = await auth();
    if (!session?.user?.id) throw new UnauthorizedError();

    await connectDB();
    const result = await Chat.deleteMany({ userId: session.user.id });

    return NextResponse.json({ deletedCount: result.deletedCount });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/chats" });
  }
}
