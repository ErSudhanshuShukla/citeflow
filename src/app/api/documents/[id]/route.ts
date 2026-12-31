import { NextRequest, NextResponse } from "next/server";
import { NotFoundError, handleApiError } from "@/lib/errors";
import { connectDB } from "@/lib/mongodb";
import {
  requireValidChatContext,
  type ChatRouteContext,
} from "@/lib/routeAuth";
import KnowledgeDoc from "@/models/Document";
import KnowledgeChunk from "@/models/KnowledgeChunk";

// DELETE /api/documents/[id] — Delete a knowledge document and its embedded chunks
export async function DELETE(_req: NextRequest, context: ChatRouteContext) {
  try {
    const { userId, id } = await requireValidChatContext(context);
    await connectDB();

    const deleted = await KnowledgeDoc.findOneAndDelete({ _id: id, userId });
    if (!deleted) throw new NotFoundError("Document not found.");
    await KnowledgeChunk.deleteMany({ docId: id, userId });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/documents/[id]" });
  }
}
