import { NextRequest, NextResponse } from "next/server";
import { BadRequestError, handleApiError } from "@/lib/errors";
import { connectDB } from "@/lib/mongodb";
import { chunkText } from "@/lib/rag";
import { assertDocCapacity, requireUser } from "@/lib/routeAuth";
import { createDocumentSchema, parseOrThrow } from "@/lib/validators";
import KnowledgeDoc from "@/models/Document";

// GET /api/documents — List user's saved knowledge documents (omits raw chunk text)
export async function GET() {
  try {
    const user = await requireUser();

    await connectDB();
    const docs = await KnowledgeDoc.find({ userId: user.id })
      .select("_id title charCount chunks updatedAt")
      .sort({ updatedAt: -1 })
      .limit(30)
      .lean();

    return NextResponse.json({
      documents: docs.map((doc) => ({
        id: doc._id.toString(),
        title: doc.title,
        charCount: doc.charCount,
        chunkCount: doc.chunks.length,
        updatedAt: doc.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err, { route: "GET /api/documents" });
  }
}

// POST /api/documents — Save and chunk a note/text/markdown document for RAG
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();

    const rawBody = await req.json().catch(() => null);
    const { title, content } = parseOrThrow(createDocumentSchema, rawBody);

    await connectDB();
    await assertDocCapacity(user.id, user.email, "add");

    const chunks = chunkText(content);

    const doc = await KnowledgeDoc.create({
      userId: user.id,
      title,
      chunks,
      charCount: content.length,
    });

    return NextResponse.json(
      {
        document: {
          id: doc._id.toString(),
          title: doc.title,
          charCount: doc.charCount,
          chunkCount: chunks.length,
          updatedAt: doc.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, { route: "POST /api/documents" });
  }
}

// DELETE /api/documents?all=true — Delete all Knowledge documents owned by the user
export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser();

    if (req.nextUrl.searchParams.get("all") !== "true") {
      throw new BadRequestError("Pass ?all=true to clear all documents.");
    }

    await connectDB();
    const result = await KnowledgeDoc.deleteMany({ userId: user.id });

    return NextResponse.json({ deletedCount: result.deletedCount });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/documents" });
  }
}
