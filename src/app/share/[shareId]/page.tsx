import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChatMessages } from "@/components/chat/ChatMessages";
import { CiteFlowLogo } from "@/components/ui/CiteFlowLogo";
import { ConversationSkeleton } from "@/components/ui/Skeletons";
import { connectDB } from "@/lib/core/mongodb";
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
      <div className="flex min-h-dvh flex-col items-center justify-center bg-black px-4 text-center text-[#ececec]">
        <CiteFlowLogo className="mb-4 size-10 text-white" />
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
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-black text-[#ececec]">
      {/* Fixed header matching main workspace height & style */}
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/6 bg-black px-4 md:h-14">
        <Link href="/" className="flex items-center gap-2 text-white">
          <CiteFlowLogo className="size-5.5 md:size-5" />
          <span className="text-[17px] font-semibold tracking-tight md:text-[15px]">
            CiteFlow
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="hidden rounded-full border border-white/10 bg-white/6 px-2.5 py-1 text-[11px] font-medium text-[#b4b4b4] sm:inline">
            Read-only · {modelLabel}
          </span>
          <Link
            href="/"
            className="rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-[#0d0d0d] transition hover:bg-[#e5e5e5] active:scale-95"
          >
            Try CiteFlow
          </Link>
        </div>
      </header>

      {/* Scrollable conversation body matching main page scrollbar & spacing */}
      <main className="scrollbar-thin flex-1 overflow-y-auto px-4 py-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
          <div className="border-b border-white/8 pb-4">
            <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
              {chat.title}
            </h1>
            <p className="mt-1 text-xs text-[#9b9b9b]">
              Shared read-only conversation ·{" "}
              {new Date(chat.updatedAt).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
          </div>

          <ChatMessages messages={chat.messages} />
          <div className="h-2" />
        </div>
      </main>

      {/* Fixed footer matching main workspace safe-area spacing */}
      <footer className="shrink-0 border-t border-white/6 bg-black px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 text-center text-[11px] text-[#8e8e8e]">
        CiteFlow is AI and can make mistakes. Read-only shared chat.{" "}
        <Link
          href="/"
          className="text-[#d4d4d4] underline underline-offset-2 transition hover:text-white"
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
        <div className="flex h-dvh w-full flex-col overflow-hidden bg-black text-[#ececec]">
          <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/6 px-4 md:h-14">
            <div className="flex items-center gap-2 text-white">
              <CiteFlowLogo className="size-5.5 md:size-5" />
              <span className="text-[17px] font-semibold tracking-tight md:text-[15px]">
                CiteFlow
              </span>
            </div>
          </header>
          <ConversationSkeleton />
          <footer className="shrink-0 border-t border-white/6 bg-black px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
            <div className="mx-auto h-3.5 w-64 max-w-full animate-pulse rounded bg-white/5" />
          </footer>
        </div>
      }
    >
      <SharedChatContent params={params} />
    </Suspense>
  );
}
