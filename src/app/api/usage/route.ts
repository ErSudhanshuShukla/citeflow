import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { UnauthorizedError, handleApiError } from "@/lib/errors";
import {
  MAX_DOCUMENTS_PER_USER,
  getDailyUsage,
  getQuotaKey,
  isAdminEmail,
} from "@/lib/rateLimit";

// GET /api/usage — Returns the signed-in user's remaining daily message quota
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) throw new UnauthorizedError();

    if (isAdminEmail(session.user.email)) {
      return NextResponse.json({
        unlimited: true,
        used: 0,
        limit: 0,
        remaining: 0,
        resetInSeconds: 0,
        maxDocuments: MAX_DOCUMENTS_PER_USER,
      });
    }

    const quotaKey = getQuotaKey(session.user.email, session.user.id);
    const usage = await getDailyUsage(quotaKey);
    return NextResponse.json({
      unlimited: false,
      ...usage,
      maxDocuments: MAX_DOCUMENTS_PER_USER,
    });
  } catch (err) {
    return handleApiError(err, { route: "GET /api/usage" });
  }
}
