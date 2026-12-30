import crypto from "crypto";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import Chat from "@/models/Chat";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// POST /api/chats/[id]/share — Enable public read-only sharing for a chat owned by the user.
export async function POST(_req: NextRequest, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid chat ID." }, { status: 400 });
  }

  try {
    await connectDB();

    const chat = await Chat.findOne({ _id: id, userId: session.user.id }).select(
      "_id isShared shareId"
    );
    if (!chat) {
      return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    }

    // Reuse existing token so sharing the same chat repeatedly keeps links stable
    const shareId =
      chat.isShared && chat.shareId
        ? chat.shareId
        : crypto.randomBytes(9).toString("base64url");

    chat.isShared = true;
    chat.shareId = shareId;
    await chat.save();

    return NextResponse.json({
      shareId,
      shareUrl: `/share/${shareId}`,
    });
  } catch (err) {
    console.error("Failed to share chat:", err);
    return NextResponse.json(
      { error: "Failed to create share link." },
      { status: 500 }
    );
  }
}

// DELETE /api/chats/[id]/share — Revoke the public share link immediately.
export async function DELETE(_req: NextRequest, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid chat ID." }, { status: 400 });
  }

  try {
    await connectDB();

    const updated = await Chat.findOneAndUpdate(
      { _id: id, userId: session.user.id },
      { $set: { isShared: false }, $unset: { shareId: "" } },
      { new: true }
    );

    if (!updated) {
      return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    }

    return NextResponse.json({ revoked: true });
  } catch (err) {
    console.error("Failed to revoke share link:", err);
    return NextResponse.json(
      { error: "Failed to revoke share link." },
      { status: 500 }
    );
  }
}
