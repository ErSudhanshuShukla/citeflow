import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { NotFoundError, UnauthorizedError, handleApiError } from "@/lib/errors";
import { connectDB } from "@/lib/mongodb";
import { parseOrThrow, userPreferencesSchema } from "@/lib/validators";
import User from "@/models/User";

// GET /api/user/preferences — Fetch persisted UI preferences for the signed-in user
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) throw new UnauthorizedError();

    await connectDB();
    const user = await User.findById(session.user.id)
      .select("preferences")
      .lean();

    if (!user) throw new NotFoundError("User not found.");

    return NextResponse.json({
      preferences: {
        desktopSidebarOpen: user.preferences?.desktopSidebarOpen ?? true,
      },
    });
  } catch (err) {
    return handleApiError(err, { route: "GET /api/user/preferences" });
  }
}

// PATCH /api/user/preferences — Update persisted UI preferences in MongoDB
export async function PATCH(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) throw new UnauthorizedError();

    const rawBody = await req.json().catch(() => null);
    const { desktopSidebarOpen } = parseOrThrow(userPreferencesSchema, rawBody);

    await connectDB();
    const updated = await User.findByIdAndUpdate(
      session.user.id,
      { $set: { "preferences.desktopSidebarOpen": desktopSidebarOpen } },
      { new: true }
    )
      .select("preferences")
      .lean();

    if (!updated) throw new NotFoundError("User not found.");

    return NextResponse.json({
      preferences: {
        desktopSidebarOpen: updated.preferences?.desktopSidebarOpen ?? true,
      },
    });
  } catch (err) {
    return handleApiError(err, { route: "PATCH /api/user/preferences" });
  }
}
