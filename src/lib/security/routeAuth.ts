import mongoose from "mongoose";
import { auth } from "@/auth";
import { BadRequestError, UnauthorizedError } from "@/lib/core/errors";
import { MAX_DOCUMENTS_PER_USER, isAdminEmail } from "@/lib/security/rateLimit";
import KnowledgeDoc from "@/models/Document";

export type ChatRouteContext = {
  params: Promise<{ id: string }>;
};

export interface AuthedUser {
  id: string;
  email?: string | null;
}

// Shared auth guard for API routes: guarantees a signed-in user ID
export async function requireUser(message?: string): Promise<AuthedUser> {
  const session = await auth();
  if (!session?.user?.id) throw new UnauthorizedError(message);
  return { id: session.user.id, email: session.user.email };
}

// Shared guard for /api/chats/[id] & /api/documents/[id]: checks auth & ObjectId format
export async function requireValidChatContext(context: ChatRouteContext) {
  const user = await requireUser();

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new BadRequestError("Invalid ID.");
  }

  return { userId: user.id, id };
}

// Enforces per-user Knowledge document cap for non-admin accounts (caller must call connectDB first)
export async function assertDocCapacity(
  userId: string,
  email?: string | null,
  action: "add" | "upload" = "add"
): Promise<void> {
  if (isAdminEmail(email)) return;
  const existingCount = await KnowledgeDoc.countDocuments({ userId });
  if (existingCount >= MAX_DOCUMENTS_PER_USER) {
    throw new BadRequestError(
      `Maximum ${MAX_DOCUMENTS_PER_USER} documents allowed. Delete one to ${action} another.`
    );
  }
}
