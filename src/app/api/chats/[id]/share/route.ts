import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { NotFoundError, handleApiError } from "@/lib/core/errors";
import { connectDB } from "@/lib/core/mongodb";
import {
  requireValidChatContext,
  type ChatRouteContext,
} from "@/lib/security/routeAuth";
import Chat from "@/models/Chat";

// POST /api/chats/[id]/share — Enable public read-only sharing
export async function POST(_req: NextRequest, context: ChatRouteContext) {
  try {
    const { userId, id } = await requireValidChatContext(context);
    await connectDB();

    const chat = await Chat.findOne({ _id: id, userId })
      .select("_id isShared shareId")
      .lean();
    if (!chat) throw new NotFoundError("Chat not found.");

    const shareId =
      chat.isShared && chat.shareId
        ? chat.shareId
        : crypto.randomBytes(9).toString("base64url");

    // Preserve updatedAt so sharing an older chat does not reorder Recents
    await Chat.updateOne(
      { _id: chat._id, userId },
      { $set: { isShared: true, shareId } },
      { timestamps: false }
    );

    return NextResponse.json({ shareId, shareUrl: `/share/${shareId}` });
  } catch (err) {
    return handleApiError(err, { route: "POST /api/chats/[id]/share" });
  }
}

// DELETE /api/chats/[id]/share — Revoke the public share link immediately
export async function DELETE(_req: NextRequest, context: ChatRouteContext) {
  try {
    const { userId, id } = await requireValidChatContext(context);
    await connectDB();

    const updated = await Chat.findOneAndUpdate(
      { _id: id, userId },
      { $set: { isShared: false }, $unset: { shareId: "" } },
      { returnDocument: "after", timestamps: false }
    );
    if (!updated) throw new NotFoundError("Chat not found.");

    return NextResponse.json({ revoked: true });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/chats/[id]/share" });
  }
}
