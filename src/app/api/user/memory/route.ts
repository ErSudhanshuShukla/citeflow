import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import {
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
  handleApiError,
} from "@/lib/errors";
import { MAX_MEMORIES_PER_USER, MAX_MEMORY_LENGTH } from "@/lib/memory";
import { connectDB } from "@/lib/mongodb";
import { parseOrThrow } from "@/lib/validators";
import User from "@/models/User";

const createMemorySchema = z.object({
  content: z
    .string()
    .trim()
    .min(3, "Memory must be at least 3 characters.")
    .max(MAX_MEMORY_LENGTH, `Memory must be under ${MAX_MEMORY_LENGTH} characters.`),
});

// GET /api/user/memory — List the signed-in user's saved memories
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) throw new UnauthorizedError();

    await connectDB();
    const user = await User.findById(session.user.id).select("memories").lean();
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
    const session = await auth();
    if (!session?.user?.id) throw new UnauthorizedError();

    const rawBody = await req.json().catch(() => null);
    const { content } = parseOrThrow(createMemorySchema, rawBody);

    await connectDB();
    const user = await User.findById(session.user.id).select("memories");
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
    const session = await auth();
    if (!session?.user?.id) throw new UnauthorizedError();

    const id = req.nextUrl.searchParams.get("id");
    const clearAll = req.nextUrl.searchParams.get("all") === "true";

    if (!id && !clearAll) {
      throw new BadRequestError("Provide ?id=<memoryId> or ?all=true.");
    }

    await connectDB();
    if (clearAll) {
      await User.findByIdAndUpdate(session.user.id, {
        $set: { memories: [] },
      });
      return NextResponse.json({ cleared: true });
    }

    await User.findByIdAndUpdate(session.user.id, {
      $pull: { memories: { id } },
    });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, { route: "DELETE /api/user/memory" });
  }
}
