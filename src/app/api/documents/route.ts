import { NextRequest, NextResponse } from "next/server";
import { createKnowledgeDocument } from "@/lib/ai/knowledge";
import { BadRequestError, handleApiError } from "@/lib/core/errors";
import { connectDB } from "@/lib/core/mongodb";
import {
  assertRateLimit,
  getQuotaKey,
  isAdminEmail,
} from "@/lib/security/rateLimit";
import { assertDocCapacity, requireUser } from "@/lib/security/routeAuth";
import { createDocumentSchema, parseOrThrow } from "@/lib/security/validators";
import KnowledgeDoc from "@/models/Document";
import KnowledgeChunk from "@/models/KnowledgeChunk";

// GET /api/documents — Fast metadata-only list (vectors live in KnowledgeChunk)
export async function GET() {
  try {
    const user = await requireUser();

    await connectDB();
    const docs = await KnowledgeDoc.find({ userId: user.id })
      .select("_id title charCount chunkCount updatedAt")
      .sort({ updatedAt: -1 })
      .limit(30)
      .lean();

    return NextResponse.json({
      documents: docs.map((doc) => ({
        id: doc._id.toString(),
        title: doc.title,
        charCount: doc.charCount,
        chunkCount: doc.chunkCount,
        updatedAt: doc.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err, { route: "GET /api/documents" });
  }
}

// POST /api/documents — Chunk, embed with Gemini, and store vectors in MongoDB Atlas Vector Search
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    if (!isAdminEmail(user.email)) {
      await assertRateLimit(getQuotaKey(user.email, user.id));
    }

    const rawBody = await req.json().catch(() => null);
    const { title, content } = parseOrThrow(createDocumentSchema, rawBody);

    await connectDB();
    await assertDocCapacity(user.id, user.email, "add");

    const document = await createKnowledgeDocument({
      userId: user.id,
      email: user.email,
      title,
      content,
      action: "add",
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (err) {
    return handleApiError(err, { route: "POST /api/documents" });
  }
}

// DELETE /api/documents?all=true — Delete all Knowledge documents and embedded chunks owned by the user
export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser();

    if (req.nextUrl.searchParams.get("all") !== "true") {
      throw new BadRequestError("Pass ?all=true to clear all documents.");
    }

    await connectDB();
    const [result] = await Promise.all([
      KnowledgeDoc.deleteMany({ userId: user.id }),
      KnowledgeChunk.deleteMany({ userId: user.id }),
    ]);

    return NextResponse.json({ deletedCount: result.deletedCount });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/documents" });
  }
}
