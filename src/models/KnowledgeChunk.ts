import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Stores one embedded chunk per document in `knowledgechunks` for
 * MongoDB Atlas Vector Search (`$vectorSearch` index: `knowledge_vector_index`).
 */
const knowledgeChunkSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    docId: {
      type: Schema.Types.ObjectId,
      ref: "KnowledgeDoc",
      required: true,
    },
    docTitle: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    chunkIndex: {
      type: Number,
      required: true,
    },
    parentIndex: {
      type: Number,
      default: 0,
    },
    text: {
      type: String,
      required: true,
    },
    parentText: {
      type: String,
      default: "",
    },
    embedding: {
      type: [Number],
      required: true,
    },
  },
  { timestamps: false, collection: "knowledgechunks" }
);

knowledgeChunkSchema.index({ userId: 1, docId: 1 });

export type IKnowledgeChunk = InferSchemaType<typeof knowledgeChunkSchema>;

if (
  mongoose.models.KnowledgeChunk &&
  !mongoose.models.KnowledgeChunk.schema.path("parentText")
) {
  mongoose.deleteModel("KnowledgeChunk");
}

const KnowledgeChunk: Model<IKnowledgeChunk> =
  mongoose.models.KnowledgeChunk ||
  mongoose.model<IKnowledgeChunk>("KnowledgeChunk", knowledgeChunkSchema);

export default KnowledgeChunk;
