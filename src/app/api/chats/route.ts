import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import Chat from "@/models/Chat";

// GET /api/chats — List the signed-in user's chats for the sidebar.
// Explicitly excludes `messages` so sidebar loads stay small and fast.
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();

    const chats = await Chat.find({ userId: session.user.id })
      .select("_id title model updatedAt")
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();

    const formatted = chats.map((chat) => ({
      id: chat._id.toString(),
      title: chat.title,
      model: chat.model,
      updatedAt: chat.updatedAt.toISOString(),
    }));

    return NextResponse.json({ chats: formatted });
  } catch (err) {
    console.error("Failed to fetch chats:", err);
    return NextResponse.json(
      { error: "Failed to load chat history." },
      { status: 500 }
    );
  }
}

// POST /api/chats — Create a new empty chat belonging to the signed-in user.
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      title?: string;
      model?: string;
    };

    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 100)
        : "New chat";
    const model =
      typeof body.model === "string" && body.model.trim()
        ? body.model.trim()
        : process.env.FREEAI_MODEL || "auto/chat:free";

    await connectDB();

    const chat = await Chat.create({
      userId: session.user.id,
      title,
      model,
      messages: [],
    });

    return NextResponse.json(
      {
        chat: {
          id: chat._id.toString(),
          title: chat.title,
          model: chat.model,
          updatedAt: chat.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Failed to create chat:", err);
    return NextResponse.json(
      { error: "Failed to create chat." },
      { status: 500 }
    );
  }
}

// DELETE /api/chats — Permanently delete ALL chats belonging to the signed-in user.
export async function DELETE() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();

    // Always scoped by userId so users can only clear their own history
    const result = await Chat.deleteMany({ userId: session.user.id });

    return NextResponse.json({ deletedCount: result.deletedCount });
  } catch (err) {
    console.error("Failed to clear chats:", err);
    return NextResponse.json(
      { error: "Failed to clear chat history." },
      { status: 500 }
    );
  }
}
