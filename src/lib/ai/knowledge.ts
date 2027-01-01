// Shared Knowledge document ingestion helper (chunk -> embed -> persist with rollback).
import { embedDocuments } from "@/lib/ai/embeddings";
import { chunkParentChild } from "@/lib/ai/rag";
import { BadRequestError } from "@/lib/core/errors";
import { MAX_DOCUMENTS_PER_USER, isAdminEmail } from "@/lib/security/rateLimit";
import KnowledgeDoc from "@/models/Document";
import KnowledgeChunk from "@/models/KnowledgeChunk";

export interface CreatedKnowledgeDoc {
  id: string;
  title: string;
  charCount: number;
  chunkCount: number;
  updatedAt: string;
}

export async function createKnowledgeDocument({
  userId,
  email,
  title,
  content,
  action = "add",
}: {
  userId: string;
  email?: string | null;
  title: string;
  content: string;
  action?: "add" | "upload";
}): Promise<CreatedKnowledgeDoc> {
  const chunks = chunkParentChild(content);
  const embeddings = await embedDocuments(chunks.map((c) => c.text));

  const doc = await KnowledgeDoc.create({
    userId,
    title,
    charCount: content.length,
    chunkCount: chunks.length,
  });

  // Race-free cap check: if concurrent uploads slipped past the pre-check,
  // only the first MAX_DOCUMENTS_PER_USER docs ordered by (createdAt, _id) are kept.
  if (!isAdminEmail(email)) {
    const allowed = await KnowledgeDoc.find({ userId })
      .select("_id")
      .sort({ createdAt: 1, _id: 1 })
      .limit(MAX_DOCUMENTS_PER_USER)
      .lean();
    const docIdStr = doc._id.toString();
    const withinLimit = allowed.some((d) => d._id.toString() === docIdStr);
    if (!withinLimit) {
      await KnowledgeDoc.deleteOne({ _id: doc._id, userId });
      throw new BadRequestError(
        `Maximum ${MAX_DOCUMENTS_PER_USER} documents allowed. Delete one to ${action} another.`
      );
    }
  }

  try {
    await KnowledgeChunk.insertMany(
      chunks.map((chunk, i) => ({
        userId,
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
    await Promise.allSettled([
      KnowledgeChunk.deleteMany({ docId: doc._id, userId }),
      KnowledgeDoc.deleteOne({ _id: doc._id, userId }),
    ]);
    throw err;
  }

  return {
    id: doc._id.toString(),
    title: doc.title,
    charCount: doc.charCount,
    chunkCount: chunks.length,
    updatedAt: doc.updatedAt.toISOString(),
  };
}
