import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

// Subdocument schema for individual conversation turns.
// Stored inline inside each Chat document since conversations are loaded as a unit.
const messageSchema = new Schema(
  {
    role: {
      type: String,
      enum: ["user", "assistant", "system"],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
  },
  { _id: false, timestamps: { createdAt: true, updatedAt: false } }
);

const chatSchema = new Schema(
  {
    // Owner reference — every API query scopes by userId to prevent cross-user access
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: {
      type: String,
      trim: true,
      default: "New chat",
      maxlength: 100,
    },
    model: {
      type: String,
      default: "auto/chat:free",
    },
    messages: {
      type: [messageSchema],
      default: [],
    },
    // Public read-only sharing uses an unguessable token instead of exposing _id
    summary: {
      type: String,
      default: "",
      maxlength: 1000,
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    isShared: {
      type: Boolean,
      default: false,
    },
    shareId: {
      type: String,
    },
  },
  { timestamps: true }
);

// Compound index speeds up the sidebar query: pinned first, then newest updated
chatSchema.index({ userId: 1, isPinned: -1, updatedAt: -1 });

// Partial unique index keeps public share lookups tiny & instant (only indexes active links)
chatSchema.index(
  { shareId: 1 },
  {
    unique: true,
    partialFilterExpression: { isShared: true, shareId: { $type: "string" } },
  }
);

// Covers search_past_chats (sort updatedAt desc) and single-field userId lookups
chatSchema.index({ userId: 1, updatedAt: -1 });

export type IChat = InferSchemaType<typeof chatSchema>;

// Recompile cached model if schema changed during Next.js dev hot reload
if (
  mongoose.models.Chat &&
  (!mongoose.models.Chat.schema.path("isPinned") ||
    !mongoose.models.Chat.schema.path("isShared") ||
    !mongoose.models.Chat.schema.path("shareId") ||
    !mongoose.models.Chat.schema.path("summary"))
) {
  mongoose.deleteModel("Chat");
}

const Chat: Model<IChat> =
  mongoose.models.Chat || mongoose.model<IChat>("Chat", chatSchema);

export default Chat;
