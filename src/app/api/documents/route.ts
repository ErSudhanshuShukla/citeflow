import { NextRequest, NextResponse } from "next/server";
import { embedDocuments } from "@/lib/embeddings";
import { BadRequestError, handleApiError } from "@/lib/errors";
import { connectDB } from "@/lib/mongodb";
import { chunkParentChild } from "@/lib/rag";
import { assertDocCapacity, requireUser } from "@/lib/routeAuth";
import { createDocumentSchema, parseOrThrow } from "@/lib/validators";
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

    const rawBody = await req.json().catch(() => null);
    const { title, content } = parseOrThrow(createDocumentSchema, rawBody);

    await connectDB();
    await assertDocCapacity(user.id, user.email, "add");

    const chunks = chunkParentChild(content);
    const embeddings = await embedDocuments(chunks.map((c) => c.text));

    const doc = await KnowledgeDoc.create({
      userId: user.id,
      title,
      charCount: content.length,
      chunkCount: chunks.length,
    });

    try {
      await KnowledgeChunk.insertMany(
        chunks.map((chunk, i) => ({
          userId: user.id,
          docId: doc._id,
          docTitle: title,
          chunkIndex: chunk.index,
          parentIndex: chunk.parentIndex,
          text: chunk.text,
          parentText: chunk.parentText,
          embedding: embeddings[i],
        }))
      );
    } catch (err) {
      await KnowledgeDoc.deleteOne({ _id: doc._id, userId: user.id });
      throw err;
    }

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
