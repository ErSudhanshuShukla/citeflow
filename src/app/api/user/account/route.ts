import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { UnauthorizedError, handleApiError } from "@/lib/errors";
import { connectDB } from "@/lib/mongodb";
import Chat from "@/models/Chat";
import KnowledgeDoc from "@/models/Document";
import User from "@/models/User";

/**
 * DELETE /api/user/account — Permanently deletes the signed-in user's account
 * and all owned data (chats, shared links, Knowledge documents, and user profile).
 */
export async function DELETE() {
  try {
    const session = await auth();
    if (!session?.user?.id) throw new UnauthorizedError();

    const userId = session.user.id;
    await connectDB();

    await Promise.all([
      Chat.deleteMany({ userId }),
      KnowledgeDoc.deleteMany({ userId }),
      User.findByIdAndDelete(userId),
    ]);

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/user/account" });
  }
}
