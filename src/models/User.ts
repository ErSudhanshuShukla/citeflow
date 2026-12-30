import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const userSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    image: { type: String, default: "" },
    preferences: {
      desktopSidebarOpen: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

export type IUser = InferSchemaType<typeof userSchema>;

// Recompile cached model if schema changed during Next.js dev hot reload
if (
  mongoose.models.User &&
  !mongoose.models.User.schema.path("preferences.desktopSidebarOpen")
) {
  mongoose.deleteModel("User");
}

const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>("User", userSchema);

export default User;
