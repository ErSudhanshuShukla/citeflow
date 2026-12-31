import { NextRequest, NextResponse } from "next/server";
import { NotFoundError, handleApiError } from "@/lib/core/errors";
import { connectDB } from "@/lib/core/mongodb";
import { requireUser } from "@/lib/security/routeAuth";
import { parseOrThrow, userPreferencesSchema } from "@/lib/security/validators";
import User from "@/models/User";

// GET /api/user/preferences — Fetch persisted UI preferences for the signed-in user
export async function GET() {
  try {
    const authUser = await requireUser();

    await connectDB();
    const user = await User.findById(authUser.id)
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
    const authUser = await requireUser();

    const rawBody = await req.json().catch(() => null);
    const { desktopSidebarOpen } = parseOrThrow(userPreferencesSchema, rawBody);

    await connectDB();
    const updated = await User.findByIdAndUpdate(
      authUser.id,
      { $set: { "preferences.desktopSidebarOpen": desktopSidebarOpen } },
      { returnDocument: "after" }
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
