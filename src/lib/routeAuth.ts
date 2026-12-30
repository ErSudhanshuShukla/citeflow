import mongoose from "mongoose";
import { auth } from "@/auth";
import { BadRequestError, UnauthorizedError } from "@/lib/errors";

export type ChatRouteContext = {
  params: Promise<{ id: string }>;
};

// Shared guard for /api/chats/[id] routes: ensures authenticated user & valid ObjectId
export async function requireValidChatContext(context: ChatRouteContext) {
  const session = await auth();
  if (!session?.user?.id) throw new UnauthorizedError();

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new BadRequestError("Invalid chat ID.");
  }

  return { userId: session.user.id, id };
}
