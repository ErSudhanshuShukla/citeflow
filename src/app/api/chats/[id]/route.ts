import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
  handleApiError,
} from "@/lib/errors";
import { connectDB } from "@/lib/mongodb";
import { parseOrThrow, renameChatSchema } from "@/lib/validators";
import Chat from "@/models/Chat";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function requireValidChatContext(context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id) throw new UnauthorizedError();

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new BadRequestError("Invalid chat ID.");
  }

  return { userId: session.user.id, id };
}

// GET /api/chats/[id] — Fetch a single conversation with all messages
export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { userId, id } = await requireValidChatContext(context);
    await connectDB();

    const chat = await Chat.findOne({ _id: id, userId }).lean();
    if (!chat) throw new NotFoundError("Chat not found.");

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
    return handleApiError(err, { route: "GET /api/chats/[id]" });
  }
}

// PATCH /api/chats/[id] — Rename an existing chat owned by the user
export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { userId, id } = await requireValidChatContext(context);
    const rawBody = await req.json().catch(() => null);
    const { title } = parseOrThrow(renameChatSchema, rawBody);

    await connectDB();
    const updated = await Chat.findOneAndUpdate(
      { _id: id, userId },
      { title: title.slice(0, 100) },
      { new: true }
    )
      .select("_id title model updatedAt")
      .lean();

    if (!updated) throw new NotFoundError("Chat not found.");

    return NextResponse.json({
      chat: {
        id: updated._id.toString(),
        title: updated.title,
        model: updated.model,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    return handleApiError(err, { route: "PATCH /api/chats/[id]" });
  }
}

// DELETE /api/chats/[id] — Delete a chat owned by the user
export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const { userId, id } = await requireValidChatContext(context);
    await connectDB();

    const deleted = await Chat.findOneAndDelete({ _id: id, userId });
    if (!deleted) throw new NotFoundError("Chat not found.");

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/chats/[id]" });
  }
}
