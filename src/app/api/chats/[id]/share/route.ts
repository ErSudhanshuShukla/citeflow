import crypto from "crypto";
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
import Chat from "@/models/Chat";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function requireValidShareContext(context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id) throw new UnauthorizedError();

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new BadRequestError("Invalid chat ID.");
  }

  return { userId: session.user.id, id };
}

// POST /api/chats/[id]/share — Enable public read-only sharing
export async function POST(_req: NextRequest, context: RouteContext) {
  try {
    const { userId, id } = await requireValidShareContext(context);
    await connectDB();

    const chat = await Chat.findOne({ _id: id, userId }).select(
      "_id isShared shareId"
    );
    if (!chat) throw new NotFoundError("Chat not found.");

    const shareId =
      chat.isShared && chat.shareId
        ? chat.shareId
        : crypto.randomBytes(9).toString("base64url");

    chat.isShared = true;
    chat.shareId = shareId;
    await chat.save();

    return NextResponse.json({ shareId, shareUrl: `/share/${shareId}` });
  } catch (err) {
    return handleApiError(err, { route: "POST /api/chats/[id]/share" });
  }
}

// DELETE /api/chats/[id]/share — Revoke the public share link immediately
export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const { userId, id } = await requireValidShareContext(context);
    await connectDB();

    const updated = await Chat.findOneAndUpdate(
      { _id: id, userId },
      { $set: { isShared: false }, $unset: { shareId: "" } },
      { new: true }
    );
    if (!updated) throw new NotFoundError("Chat not found.");

    return NextResponse.json({ revoked: true });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/chats/[id]/share" });
  }
}
