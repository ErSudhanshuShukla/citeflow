import { NextRequest, NextResponse } from "next/server";
import {
  BadRequestError,
  NotFoundError,
  handleApiError,
} from "@/lib/errors";
import { connectDB } from "@/lib/mongodb";
import {
  requireValidChatContext,
  type ChatRouteContext,
} from "@/lib/routeAuth";
import { parseOrThrow, updateChatSchema } from "@/lib/validators";
import Chat from "@/models/Chat";
import ChatChunk from "@/models/ChatChunk";

// GET /api/chats/[id] — Fetch a single conversation with all messages
export async function GET(_req: NextRequest, context: ChatRouteContext) {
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
        isPinned: Boolean(chat.isPinned),
        isShared: Boolean(chat.isShared),
        shareId: chat.isShared ? (chat.shareId ?? null) : null,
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

// PATCH /api/chats/[id] — Rename or pin/unpin an existing chat owned by the user
export async function PATCH(req: NextRequest, context: ChatRouteContext) {
  try {
    const { userId, id } = await requireValidChatContext(context);
    const rawBody = await req.json().catch(() => null);
    const payload = parseOrThrow(updateChatSchema, rawBody);
    if (payload.title === undefined && payload.isPinned === undefined) {
      throw new BadRequestError("Nothing to update.");
    }

    const updates: { title?: string; isPinned?: boolean } = {};
    if (payload.title !== undefined) updates.title = payload.title.slice(0, 100);
    if (payload.isPinned !== undefined) updates.isPinned = payload.isPinned;

    await connectDB();
    const updated = await Chat.findOneAndUpdate(
      { _id: id, userId },
      { $set: updates },
      { new: true }
    )
      .select("_id title model updatedAt isPinned isShared shareId")
      .lean();

    if (!updated) throw new NotFoundError("Chat not found.");

    return NextResponse.json({
      chat: {
        id: updated._id.toString(),
        title: updated.title,
        model: updated.model,
        updatedAt: updated.updatedAt.toISOString(),
        isPinned: Boolean(updated.isPinned),
        isShared: Boolean(updated.isShared),
        shareId: updated.isShared ? (updated.shareId ?? null) : null,
      },
    });
  } catch (err) {
    return handleApiError(err, { route: "PATCH /api/chats/[id]" });
  }
}

// DELETE /api/chats/[id] — Delete a chat owned by the user
export async function DELETE(_req: NextRequest, context: ChatRouteContext) {
  try {
    const { userId, id } = await requireValidChatContext(context);
    await connectDB();

    const deleted = await Chat.findOneAndDelete({ _id: id, userId });
    if (!deleted) throw new NotFoundError("Chat not found.");
    await ChatChunk.deleteMany({ chatId: id, userId });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/chats/[id]" });
  }
}
