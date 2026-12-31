import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { connectDB } from "@/lib/core/mongodb";
import { logger } from "@/lib/core/logger";
import User from "@/models/User";

// Auth.js v5 automatically reads AUTH_SECRET, AUTH_GOOGLE_ID, and AUTH_GOOGLE_SECRET from .env.local
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt" },
  pages: {
    signIn: "/",
    error: "/",
  },
  callbacks: {
    // 1. Runs when a user signs in with Google -> save/update user in MongoDB
    async signIn({ user, profile }) {
      if (!user.email) return false;

      const avatar =
        user.image ??
        (typeof profile?.picture === "string" ? profile.picture : "");

      try {
        await connectDB();

        await User.findOneAndUpdate(
          { email: user.email.toLowerCase() },
          {
            name: user.name ?? "User",
            email: user.email.toLowerCase(),
            image: avatar,
          },
          { upsert: true, returnDocument: "after" }
        );

        return true;
      } catch (error) {
        logger.error("Error saving user to MongoDB", { error });
        return false;
      }
    },

    // 2. Attach MongoDB _id and avatar URL to the JWT token
    async jwt({ token, user, profile }) {
      if (user?.email) {
        const avatar =
          user.image ??
          (typeof profile?.picture === "string" ? profile.picture : undefined);

        if (avatar) {
          token.picture = avatar;
        }

        try {
          await connectDB();
          const dbUser = await User.findOne({
            email: user.email.toLowerCase(),
          }).select("_id image");

          if (dbUser) {
            token.userId = dbUser._id.toString();
            if (!token.picture && dbUser.image) {
              token.picture = dbUser.image;
            }
          }
        } catch (error) {
          logger.error("Error fetching user ID in JWT callback", { error });
        }
      } else if (!token.picture && typeof token.userId === "string") {
        // Backfill missing avatar on existing JWT cookies without forcing re-login
        try {
          await connectDB();
          const dbUser = await User.findById(token.userId)
            .select("image")
            .lean();
          if (dbUser?.image) {
            token.picture = dbUser.image;
          }
        } catch (error) {
          logger.error("Error backfilling avatar in JWT callback", { error });
        }
      }
      return token;
    },

    // 3. Expose userId and image on session.user so API routes & UI can use them
    async session({ session, token }) {
      if (session.user) {
        if (typeof token.userId === "string") {
          session.user.id = token.userId;
        }
        if (typeof token.picture === "string" && token.picture) {
          session.user.image = token.picture;
        }
      }
      return session;
    },
  },
});
