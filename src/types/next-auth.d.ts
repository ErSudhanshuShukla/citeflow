import { type DefaultSession } from "next-auth";

// Extend NextAuth types so TypeScript knows session.user.id exists
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
    } & DefaultSession["user"];
  }
}
