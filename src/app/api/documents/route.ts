import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { BadRequestError, handleApiError } from "@/lib/errors";
import { connectDB } from "@/lib/mongodb";
import { chunkText } from "@/lib/rag";
import { assertDocCapacity, requireUser } from "@/lib/routeAuth";
import { createDocumentSchema, parseOrThrow } from "@/lib/validators";
import KnowledgeDoc from "@/models/Document";

interface KnowledgeDocProjection {
  _id: mongoose.Types.ObjectId;
  title: string;
  charCount: number;
  chunkCount: number;
  updatedAt: Date;
}

// GET /api/documents — Fast aggregation pipeline for document metadata (never transfers chunk text)
export async function GET() {
  try {
    const user = await requireUser();

    await connectDB();
    const docs = await KnowledgeDoc.aggregate<KnowledgeDocProjection>([
      { $match: { userId: new mongoose.Types.ObjectId(user.id) } },
      { $sort: { updatedAt: -1 } },
      { $limit: 30 },
      {
        $project: {
          title: 1,
          charCount: 1,
          chunkCount: { $size: { $ifNull: ["$chunks", []] } },
          updatedAt: 1,
        },
      },
    ]);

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
