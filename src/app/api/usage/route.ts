import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/core/errors";
import {
  MAX_DOCUMENTS_PER_USER,
  getDailyUsage,
  getQuotaKey,
  isAdminEmail,
} from "@/lib/security/rateLimit";
import { requireUser } from "@/lib/security/routeAuth";

// GET /api/usage — Returns the signed-in user's remaining daily message quota
export async function GET() {
  try {
    const user = await requireUser();

    if (isAdminEmail(user.email)) {
      return NextResponse.json({
        unlimited: true,
        used: 0,
        limit: 0,
        remaining: 0,
        resetInSeconds: 0,
        maxDocuments: MAX_DOCUMENTS_PER_USER,
      });
    }

    const quotaKey = getQuotaKey(user.email, user.id);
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
