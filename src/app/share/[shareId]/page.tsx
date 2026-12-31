import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChatMessages } from "@/components/ChatMessages";
import { CiteFlowLogo } from "@/components/CiteFlowLogo";
import { connectDB } from "@/lib/mongodb";
import Chat from "@/models/Chat";
import { FREEAI_MODELS } from "@/types/chat";

type SharedPageProps = {
  params: Promise<{ shareId: string }>;
};

const SHARE_TOKEN_REGEX = /^[A-Za-z0-9_-]{8,32}$/;

// Dynamic title + noindex so shared read-only chats stay link-only and out of search engines
export async function generateMetadata({
  params,
}: SharedPageProps): Promise<Metadata> {
  const { shareId } = await params;
  const base: Metadata = {
    title: "Shared chat",
    description: "Read-only shared conversation on CiteFlow.",
    robots: { index: false, follow: false },
  };

  if (!SHARE_TOKEN_REGEX.test(shareId)) return base;

  try {
    await connectDB();
    const chat = await Chat.findOne({ shareId, isShared: true })
      .select("title")
      .lean();
    if (!chat?.title) return base;
    return {
      ...base,
      title: chat.title,
      openGraph: {
        title: `${chat.title} · CiteFlow`,
        description: "Read-only shared conversation on CiteFlow.",
      },
    };
  } catch {
    return base;
  }
}

async function SharedChatContent({
  params,
}: {
  params: Promise<{ shareId: string }>;
}) {
  const { shareId } = await params;

  // Skip DB connection/query entirely for malformed share tokens
  const isValidToken = SHARE_TOKEN_REGEX.test(shareId);
  let chat = null;
  if (isValidToken) {
    await connectDB();
    // Only expose safe public fields — never select or return userId/email
    chat = await Chat.findOne({ shareId, isShared: true })
      .select("title model messages updatedAt")
      .lean();
  }

  if (!chat) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#212121] px-4 text-center text-[#ececec]">
        <CiteFlowLogo className="mb-4 h-10 w-10 text-white" />
        <h1 className="text-xl font-semibold text-white">
          Shared chat not found
        </h1>
        <p className="mt-2 max-w-sm text-sm text-[#9b9b9b]">
          This link may have been revoked or deleted by its owner.
        </p>
        <Link
          href="/"
          className="mt-6 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-[#0d0d0d] transition hover:bg-[#e5e5e5]"
        >
          Open CiteFlow
        </Link>
      </div>
    );
  }

  const modelLabel =
    FREEAI_MODELS.find((m) => m.id === chat.model)?.label ?? chat.model;

  return (
    <div className="scrollbar-thin flex h-dvh flex-col overflow-y-auto bg-[#212121] text-[#ececec]">
      {/* Minimal read-only header */}
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-white/8 bg-[#212121]/90 px-4 backdrop-blur-md">
        <Link href="/" className="flex items-center gap-2 text-white">
          <CiteFlowLogo className="h-5 w-5" />
          <span className="text-[15px] font-semibold tracking-tight">
            CiteFlow
          </span>
        </Link>

        <div className="flex items-center gap-2.5">
          <span className="hidden rounded-full border border-white/10 bg-white/6 px-2.5 py-1 text-[11px] font-medium text-[#b4b4b4] sm:inline">
            Read-only · {modelLabel}
          </span>
          <Link
            href="/"
            className="rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-[#0d0d0d] transition hover:bg-[#e5e5e5]"
          >
            Try CiteFlow
          </Link>
        </div>
      </header>

      {/* Read-only conversation body */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <div className="mb-8 border-b border-white/8 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            {chat.title}
          </h1>
          <p className="mt-1.5 text-xs text-[#9b9b9b]">
            Shared read-only conversation ·{" "}
            {new Date(chat.updatedAt).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </p>
        </div>

        <div className="flex flex-col gap-6">
          <ChatMessages messages={chat.messages} />
        </div>
      </main>

      <footer className="border-t border-white/6 px-4 py-5 text-center text-xs text-[#8e8e8e]">
        This is a read-only shared chat from CiteFlow.{" "}
        <Link
          href="/"
          className="text-[#d4d4d4] underline underline-offset-2 hover:text-white"
        >
          Start your own chat
        </Link>
      </footer>
    </div>
  );
}

export default function SharedChatPage({ params }: SharedPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#212121] text-sm text-[#9b9b9b]">
          Loading shared chat...
        </div>
      }
    >
      <SharedChatContent params={params} />
    </Suspense>
  );
}
