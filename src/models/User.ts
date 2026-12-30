import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const userSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    image: { type: String, default: "" },
  },
  { timestamps: true }
);

export type IUser = InferSchemaType<typeof userSchema>;

// Reuse existing model during Next.js hot reload to avoid OverwriteModelError
const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>("User", userSchema);

export default User;
