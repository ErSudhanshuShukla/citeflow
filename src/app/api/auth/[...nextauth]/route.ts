import { handlers } from "@/auth";

// Handles /api/auth/signin, /api/auth/callback/google, /api/auth/signout, /api/auth/session
export const { GET, POST } = handlers;
