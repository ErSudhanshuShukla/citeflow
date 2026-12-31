import { NextRequest, NextResponse } from "next/server";
import { NotFoundError, handleApiError } from "@/lib/core/errors";
import { connectDB } from "@/lib/core/mongodb";
import {
  requireValidChatContext,
  type ChatRouteContext,
} from "@/lib/security/routeAuth";
import KnowledgeDoc from "@/models/Document";
import KnowledgeChunk from "@/models/KnowledgeChunk";

// DELETE /api/documents/[id] — Delete a knowledge document and its embedded chunks
export async function DELETE(_req: NextRequest, context: ChatRouteContext) {
  try {
    const { userId, id } = await requireValidChatContext(context);
    await connectDB();

    const doc = await KnowledgeDoc.findOne({ _id: id, userId })
      .select("_id")
      .lean();
    if (!doc) throw new NotFoundError("Document not found.");

    // Delete vectors first so a transient chunk error never leaves invisible orphan vectors
    await KnowledgeChunk.deleteMany({ docId: id, userId });
    await KnowledgeDoc.deleteOne({ _id: id, userId });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/documents/[id]" });
  }
}
