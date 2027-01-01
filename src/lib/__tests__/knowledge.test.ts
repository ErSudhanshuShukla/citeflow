import mongoose from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const embedDocumentsMock = vi.fn();
const createMock = vi.fn();
const findMock = vi.fn();
const deleteDocMock = vi.fn();
const insertManyMock = vi.fn();
const deleteChunksMock = vi.fn();

vi.mock("@/lib/ai/embeddings", () => ({
  embedDocuments: (...args: unknown[]) => embedDocumentsMock(...args),
}));

vi.mock("@/models/Document", () => ({
  default: {
    create: (...args: unknown[]) => createMock(...args),
    find: (...args: unknown[]) => findMock(...args),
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
    findMock.mockReset();
    deleteDocMock.mockReset();
    insertManyMock.mockReset();
    deleteChunksMock.mockReset();
  });

  function mockAllowedIds(ids: mongoose.Types.ObjectId[]) {
    findMock.mockReturnValue({
      select: () => ({
        sort: () => ({
          limit: () => ({
            lean: () => Promise.resolve(ids.map((_id) => ({ _id }))),
          }),
        }),
      }),
    });
  }

  it("deletes both the document and all chunks for docId if insertMany fails", async () => {
    embedDocumentsMock.mockResolvedValue([[0.1, 0.2]]);
    createMock.mockResolvedValue({
      _id: docId,
      title: "Test Doc",
      charCount: 30,
      updatedAt: new Date("2027-01-01T00:00:00Z"),
    });
    mockAllowedIds([docId]);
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

  it("keeps only the first 5 documents on concurrent uploads and deletes the overflow doc", async () => {
    const existingIds = Array.from(
      { length: 4 },
      () => new mongoose.Types.ObjectId()
    );
    const winningId = new mongoose.Types.ObjectId();
    const overflowId = new mongoose.Types.ObjectId();
    const allowedTop5 = [...existingIds, winningId];

    embedDocumentsMock.mockResolvedValue([[0.1, 0.2]]);
    deleteDocMock.mockResolvedValue({ deletedCount: 1 });
    insertManyMock.mockResolvedValue([]);
    mockAllowedIds(allowedTop5);

    let call = 0;
    createMock.mockImplementation(() => {
      const _id = call++ === 0 ? winningId : overflowId;
      return Promise.resolve({
        _id,
        title: _id === winningId ? "Winner" : "Overflow",
        charCount: 50,
        updatedAt: new Date("2027-01-01T00:00:00Z"),
      });
    });

    const results = await Promise.allSettled([
      createKnowledgeDocument({
        userId,
        title: "Winner",
        content: "Some sample knowledge document content for winner.",
        action: "upload",
      }),
      createKnowledgeDocument({
        userId,
        title: "Overflow",
        content: "Some sample knowledge document content for overflow.",
        action: "upload",
      }),
    ]);

    expect(results[0].status).toBe("fulfilled");
    expect(results[1].status).toBe("rejected");
    if (results[1].status === "rejected") {
      expect(results[1].reason.message).toContain("Maximum 5 documents allowed");
    }
    expect(deleteDocMock).toHaveBeenCalledTimes(1);
    expect(deleteDocMock).toHaveBeenCalledWith({ _id: overflowId, userId });
    expect(insertManyMock).toHaveBeenCalledTimes(1);
  });
});
