import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import Chat from "@/models/Chat";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// Reject malformed Mongo ObjectIds early with 400 instead of triggering a CastError (500)
function validateChatId(id: string) {
  return mongoose.isValidObjectId(id);
}

// GET /api/chats/[id] — Fetch a single conversation including all messages.
export async function GET(_req: NextRequest, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!validateChatId(id)) {
    return NextResponse.json({ error: "Invalid chat ID." }, { status: 400 });
  }

  try {
    await connectDB();

    // Scoping by userId guarantees users can only read their own conversations
    const chat = await Chat.findOne({ _id: id, userId: session.user.id }).lean();
    if (!chat) {
      return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    }

    return NextResponse.json({
      chat: {
        id: chat._id.toString(),
        title: chat.title,
        model: chat.model,
        updatedAt: chat.updatedAt.toISOString(),
        messages: chat.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      },
    });
  } catch (err) {
    console.error("Failed to fetch chat:", err);
    return NextResponse.json(
      { error: "Failed to load chat." },
      { status: 500 }
    );
  }
}

// PATCH /api/chats/[id] — Rename an existing chat owned by the signed-in user.
export async function PATCH(req: NextRequest, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!validateChatId(id)) {
    return NextResponse.json({ error: "Invalid chat ID." }, { status: 400 });
  }

  try {
    const body = (await req.json()) as { title?: string };
    const title = typeof body.title === "string" ? body.title.trim() : "";

    if (!title) {
      return NextResponse.json(
        { error: "Chat title cannot be empty." },
        { status: 400 }
      );
    }

    await connectDB();

    const updated = await Chat.findOneAndUpdate(
      { _id: id, userId: session.user.id },
      { title: title.slice(0, 100) },
      { new: true }
    )
      .select("_id title model updatedAt")
      .lean();

    if (!updated) {
      return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    }

    return NextResponse.json({
      chat: {
        id: updated._id.toString(),
        title: updated.title,
        model: updated.model,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("Failed to rename chat:", err);
    return NextResponse.json(
      { error: "Failed to rename chat." },
      { status: 500 }
    );
  }
}

// DELETE /api/chats/[id] — Delete a chat owned by the signed-in user.
export async function DELETE(_req: NextRequest, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!validateChatId(id)) {
    return NextResponse.json({ error: "Invalid chat ID." }, { status: 400 });
  }

  try {
    await connectDB();

    const deleted = await Chat.findOneAndDelete({
      _id: id,
      userId: session.user.id,
    });

    if (!deleted) {
      return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("Failed to delete chat:", err);
    return NextResponse.json(
      { error: "Failed to delete chat." },
      { status: 500 }
    );
  }
}
