import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Stores embedded chat turns in `chatchunks` for cross-chat semantic recall
 * via MongoDB Atlas Vector Search (`$vectorSearch` index: `chat_vector_index`).
 */
const chatChunkSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    chatId: {
      type: Schema.Types.ObjectId,
      ref: "Chat",
      required: true,
    },
    chatTitle: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    text: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
    },
  },
  { timestamps: false, collection: "chatchunks" }
);

chatChunkSchema.index({ userId: 1, chatId: 1 });

export type IChatChunk = InferSchemaType<typeof chatChunkSchema>;

const ChatChunk: Model<IChatChunk> =
  mongoose.models.ChatChunk ||
  mongoose.model<IChatChunk>("ChatChunk", chatChunkSchema);

export default ChatChunk;
