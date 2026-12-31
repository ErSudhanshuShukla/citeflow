import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { connectDB } from "@/lib/mongodb";
import { requireUser } from "@/lib/routeAuth";
import { createChatSchema, parseOrThrow } from "@/lib/validators";
import Chat from "@/models/Chat";
import ChatChunk from "@/models/ChatChunk";
import KnowledgeDoc from "@/models/Document";
import KnowledgeChunk from "@/models/KnowledgeChunk";
import User from "@/models/User";

interface SidebarChatProjection {
  _id: mongoose.Types.ObjectId;
  title: string;
  model: string;
  updatedAt: Date;
  isPinned: boolean;
  isShared: boolean;
  shareId: string | null;
  messageCount: number;
}

// GET /api/chats — Fast indexed aggregation pipeline for sidebar metadata
// Uses { userId: 1, isPinned: -1, updatedAt: -1 } and never transfers message bodies.
export async function GET() {
  try {
    const user = await requireUser();

    await connectDB();

    const chats = await Chat.aggregate<SidebarChatProjection>([
      { $match: { userId: new mongoose.Types.ObjectId(user.id) } },
      { $sort: { isPinned: -1, updatedAt: -1 } },
      { $limit: 50 },
      {
        $project: {
          title: 1,
          model: 1,
          updatedAt: 1,
          isPinned: { $ifNull: ["$isPinned", false] },
          isShared: { $ifNull: ["$isShared", false] },
          shareId: {
            $cond: [
              { $eq: ["$isShared", true] },
              { $ifNull: ["$shareId", null] },
              null,
            ],
          },
          messageCount: { $size: { $ifNull: ["$messages", []] } },
        },
      },
    ]);

    return NextResponse.json({
      chats: chats.map((chat) => ({
        id: chat._id.toString(),
        title: chat.title,
        model: chat.model,
        updatedAt: chat.updatedAt.toISOString(),
        isPinned: chat.isPinned,
        isShared: chat.isShared,
        shareId: chat.shareId,
        messageCount: chat.messageCount,
      })),
    });
  } catch (err) {
    return handleApiError(err, { route: "GET /api/chats" });
  }
}

// POST /api/chats — Create a new empty chat for the signed-in user
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();

    const rawBody = await req.json().catch(() => ({}));
    const body = parseOrThrow(createChatSchema, rawBody);
    const title = body.title ?? "New chat";
    const model = body.model ?? process.env.FREEAI_MODEL ?? "auto/chat:free";

    await connectDB();
    const chat = await Chat.create({
      userId: user.id,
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
          messageCount: 0,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, { route: "POST /api/chats" });
  }
}

// DELETE /api/chats — Delete all chats (+ shared links) owned by the signed-in user.
// Pass ?includeDocs=true to also delete uploaded Knowledge documents and saved memories.
export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser();

    const includeDocs =
      req.nextUrl.searchParams.get("includeDocs") === "true";

    await connectDB();
    const [chatResult] = await Promise.all([
      Chat.deleteMany({ userId: user.id }),
      ChatChunk.deleteMany({ userId: user.id }),
    ]);
    const docsResult = includeDocs
      ? await KnowledgeDoc.deleteMany({ userId: user.id })
      : null;
    if (includeDocs) {
      await Promise.all([
        KnowledgeChunk.deleteMany({ userId: user.id }),
        User.findByIdAndUpdate(user.id, { $set: { memories: [] } }),
      ]);
    }

    return NextResponse.json({
      deletedCount: chatResult.deletedCount,
      deletedDocsCount: docsResult?.deletedCount ?? 0,
    });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/chats" });
  }
}
