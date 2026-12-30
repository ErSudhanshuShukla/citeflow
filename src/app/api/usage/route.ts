import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { UnauthorizedError, handleApiError } from "@/lib/errors";
import { MAX_DOCUMENTS_PER_USER, getDailyUsage } from "@/lib/rateLimit";

// GET /api/usage — Returns the signed-in user's remaining daily message quota
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) throw new UnauthorizedError();

    const usage = await getDailyUsage(session.user.id);
    return NextResponse.json({
      ...usage,
      maxDocuments: MAX_DOCUMENTS_PER_USER,
    });
  } catch (err) {
    return handleApiError(err, { route: "GET /api/usage" });
  }
}
