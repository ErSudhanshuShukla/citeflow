import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Stores lightweight metadata for each uploaded Knowledge document.
 * Embedded chunk vectors live in the dedicated `KnowledgeChunk` collection
 * (`knowledgechunks`) for MongoDB Atlas Vector Search.
 */
const documentSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: {
      type: String,
      trim: true,
      required: true,
      maxlength: 120,
    },
    charCount: {
      type: Number,
      default: 0,
    },
    chunkCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

documentSchema.index({ userId: 1, updatedAt: -1 });

export type IDocument = InferSchemaType<typeof documentSchema>;

if (
  mongoose.models.KnowledgeDoc &&
  !mongoose.models.KnowledgeDoc.schema.path("chunkCount")
) {
  mongoose.deleteModel("KnowledgeDoc");
}

const KnowledgeDoc: Model<IDocument> =
  mongoose.models.KnowledgeDoc ||
  mongoose.model<IDocument>("KnowledgeDoc", documentSchema);

export default KnowledgeDoc;
