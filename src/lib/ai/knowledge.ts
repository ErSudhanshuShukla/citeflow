// Shared Knowledge document ingestion helper (chunk -> embed -> persist with rollback).
import { embedDocuments } from "@/lib/ai/embeddings";
import { chunkParentChild } from "@/lib/ai/rag";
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
  title,
  content,
}: {
  userId: string;
  title: string;
  content: string;
}): Promise<CreatedKnowledgeDoc> {
  const chunks = chunkParentChild(content);
  const embeddings = await embedDocuments(chunks.map((c) => c.text));

  const doc = await KnowledgeDoc.create({
    userId,
    title,
    charCount: content.length,
    chunkCount: chunks.length,
  });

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
