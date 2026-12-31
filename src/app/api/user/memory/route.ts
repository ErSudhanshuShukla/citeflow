import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { BadRequestError, NotFoundError, handleApiError } from "@/lib/core/errors";
import { MAX_MEMORIES_PER_USER } from "@/lib/ai/memory";
import { connectDB } from "@/lib/core/mongodb";
import { requireUser } from "@/lib/security/routeAuth";
import { createMemorySchema, parseOrThrow } from "@/lib/security/validators";
import User from "@/models/User";

// GET /api/user/memory — List the signed-in user's saved memories
export async function GET() {
  try {
    const authUser = await requireUser();

    await connectDB();
    const user = await User.findById(authUser.id).select("memories").lean();
    if (!user) throw new NotFoundError("User not found.");

    const memories = (user.memories ?? []).map((m) => ({
      id: m.id,
      content: m.content,
      createdAt: m.createdAt ? new Date(m.createdAt).toISOString() : "",
    }));

    return NextResponse.json({ memories, limit: MAX_MEMORIES_PER_USER });
  } catch (err) {
    return handleApiError(err, { route: "GET /api/user/memory" });
  }
}

// POST /api/user/memory — Save a new persistent memory fact (capped per user)
export async function POST(req: NextRequest) {
  try {
    const authUser = await requireUser();

    const rawBody = await req.json().catch(() => null);
    const { content } = parseOrThrow(createMemorySchema, rawBody);

    await connectDB();
    const user = await User.findById(authUser.id).select("memories");
    if (!user) throw new NotFoundError("User not found.");

    const exists = user.memories.some(
      (m) => m.content.toLowerCase() === content.toLowerCase()
    );
    if (exists) {
      throw new BadRequestError("This memory is already saved.");
    }

    if (user.memories.length >= MAX_MEMORIES_PER_USER) {
      throw new BadRequestError(
        `Maximum ${MAX_MEMORIES_PER_USER} memories allowed. Delete one to add another.`
      );
    }

    const item = {
      id: crypto.randomBytes(6).toString("hex"),
      content,
      createdAt: new Date(),
    };
    user.memories.push(item);
    await user.save();

    return NextResponse.json(
      {
        memory: {
          id: item.id,
          content: item.content,
          createdAt: item.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, { route: "POST /api/user/memory" });
  }
}

// DELETE /api/user/memory — Delete one memory (?id=...) or clear all (?all=true)
export async function DELETE(req: NextRequest) {
  try {
    const authUser = await requireUser();

    const id = req.nextUrl.searchParams.get("id");
    const clearAll = req.nextUrl.searchParams.get("all") === "true";

    if (!id && !clearAll) {
      throw new BadRequestError("Provide ?id=<memoryId> or ?all=true.");
    }

    await connectDB();
    if (clearAll) {
      await User.findByIdAndUpdate(authUser.id, {
        $set: { memories: [] },
      });
      return NextResponse.json({ cleared: true });
    }

    const updated = await User.findByIdAndUpdate(authUser.id, {
      $pull: { memories: { id } },
    });
    if (!updated) throw new NotFoundError("User not found.");
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/user/memory" });
  }
}
