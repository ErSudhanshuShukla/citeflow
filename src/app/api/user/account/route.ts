import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { connectDB } from "@/lib/mongodb";
import { requireUser } from "@/lib/routeAuth";
import Chat from "@/models/Chat";
import ChatChunk from "@/models/ChatChunk";
import KnowledgeDoc from "@/models/Document";
import KnowledgeChunk from "@/models/KnowledgeChunk";
import User from "@/models/User";

/**
 * DELETE /api/user/account — Permanently deletes the signed-in user's account
 * and all owned data (chats, shared links, Knowledge documents, and user profile).
 */
export async function DELETE() {
  try {
    const { id: userId } = await requireUser();
    await connectDB();

    await Promise.all([
      Chat.deleteMany({ userId }),
      ChatChunk.deleteMany({ userId }),
      KnowledgeDoc.deleteMany({ userId }),
      KnowledgeChunk.deleteMany({ userId }),
      User.findByIdAndDelete(userId),
    ]);

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/user/account" });
  }
}
