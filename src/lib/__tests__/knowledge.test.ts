import mongoose from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const embedDocumentsMock = vi.fn();
const createMock = vi.fn();
const deleteDocMock = vi.fn();
const insertManyMock = vi.fn();
const deleteChunksMock = vi.fn();

vi.mock("@/lib/ai/embeddings", () => ({
  embedDocuments: (...args: unknown[]) => embedDocumentsMock(...args),
}));

vi.mock("@/models/Document", () => ({
  default: {
    create: (...args: unknown[]) => createMock(...args),
    deleteOne: (...args: unknown[]) => deleteDocMock(...args),
  },
}));

vi.mock("@/models/KnowledgeChunk", () => ({
  default: {
    insertMany: (...args: unknown[]) => insertManyMock(...args),
    deleteMany: (...args: unknown[]) => deleteChunksMock(...args),
  },
}));

import { createKnowledgeDocument } from "@/lib/ai/knowledge";

describe("createKnowledgeDocument rollback", () => {
  const userId = new mongoose.Types.ObjectId().toString();
  const docId = new mongoose.Types.ObjectId();

  beforeEach(() => {
    embedDocumentsMock.mockReset();
    createMock.mockReset();
    deleteDocMock.mockReset();
    insertManyMock.mockReset();
    deleteChunksMock.mockReset();
  });

  it("deletes both the document and all chunks for docId if insertMany fails", async () => {
    embedDocumentsMock.mockResolvedValue([[0.1, 0.2]]);
    createMock.mockResolvedValue({
      _id: docId,
      title: "Test Doc",
      charCount: 30,
      updatedAt: new Date("2027-01-01T00:00:00Z"),
    });
    insertManyMock.mockRejectedValue(new Error("insertMany partial failure"));
    deleteChunksMock.mockResolvedValue({ deletedCount: 1 });
    deleteDocMock.mockResolvedValue({ deletedCount: 1 });

    await expect(
      createKnowledgeDocument({
        userId,
        title: "Test Doc",
        content: "Some sample knowledge document content for testing.",
      })
    ).rejects.toThrow("insertMany partial failure");

    expect(deleteChunksMock).toHaveBeenCalledWith({ docId, userId });
    expect(deleteDocMock).toHaveBeenCalledWith({ _id: docId, userId });
  });
});
