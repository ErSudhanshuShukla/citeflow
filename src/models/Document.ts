import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const chunkSchema = new Schema(
  {
    index: { type: Number, required: true },
    text: { type: String, required: true },
  },
  { _id: false }
);

const documentSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      trim: true,
      required: true,
      maxlength: 120,
    },
    chunks: {
      type: [chunkSchema],
      default: [],
    },
    charCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

documentSchema.index({ userId: 1, updatedAt: -1 });

export type IDocument = InferSchemaType<typeof documentSchema>;

const KnowledgeDoc: Model<IDocument> =
  mongoose.models.KnowledgeDoc ||
  mongoose.model<IDocument>("KnowledgeDoc", documentSchema);

export default KnowledgeDoc;
