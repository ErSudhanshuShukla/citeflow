"use client";

import type { ReactNode, RefObject } from "react";
import { ChatMessages } from "@/components/chat/ChatMessages";
import { ArrowDownIcon } from "@/components/ui/icons";
import type { ChatMessage } from "@/types/chat";

interface ConversationPaneProps {
  messages: ChatMessage[];
  loading: boolean;
  error: string | null;
  isOffline: boolean;
  dailyRemaining?: number;
  showScrollDown: boolean;
  mainScrollRef: RefObject<HTMLElement | null>;
  bottomRef: RefObject<HTMLDivElement | null>;
  composer: ReactNode;
  onScrollChange: (showScrollDown: boolean) => void;
  onEditMessage: (index: number, nextContent: string) => void;
}

/**
 * Scrollable conversation view with auto-scroll anchor, error banner,
 * scroll-to-bottom button, offline/quota warning, and pinned composer footer.
 */
export function ConversationPane({
  messages,
  loading,
  error,
  isOffline,
  dailyRemaining,
  showScrollDown,
  mainScrollRef,
  bottomRef,
  composer,
  onScrollChange,
  onEditMessage,
}: ConversationPaneProps) {
  return (
    <>
      <main
        ref={mainScrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const distFromBottom =
            el.scrollHeight - el.scrollTop - el.clientHeight;
          onScrollChange(distFromBottom > 160);
        }}
        className="scrollbar-thin relative flex-1 overflow-y-auto px-4 py-4"
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
          <ChatMessages
            messages={messages}
            animate
            onEditMessage={loading ? undefined : onEditMessage}
          />

          {loading && messages[messages.length - 1]?.role !== "assistant" && (
            <div className="animate-fade-in flex items-center gap-2 py-1 text-sm text-[#9b9b9b]">
              <span className="size-3 animate-pulse rounded-full bg-white" />
              <span>Thinking...</span>
            </div>
          )}

          {error && (
            <div className="animate-message-in rounded-2xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          )}

          <div ref={bottomRef} className="h-2" />
        </div>
      </main>

      <footer className="relative shrink-0 bg-black px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
        {showScrollDown && (
          <button
            type="button"
            onClick={() =>
              bottomRef.current?.scrollIntoView({ behavior: "smooth" })
            }
            aria-label="Scroll to latest message"
            title="Scroll to bottom"
            className="animate-fade-in absolute -top-11 left-1/2 z-20 flex size-8 -translate-x-1/2 items-center justify-center rounded-full border border-white/15 bg-[#2a2a2a] text-[#e5e5e5] shadow-lg transition hover:bg-[#363636] active:scale-95"
          >
            <ArrowDownIcon className="size-4" />
          </button>
        )}

        {(isOffline || dailyRemaining === 0) && (
          <div className="mx-auto mb-2 max-w-3xl rounded-xl border border-amber-500/30 bg-amber-950/30 px-3.5 py-2 text-center text-xs text-amber-200">
            {isOffline
              ? "You're offline — check your internet connection."
              : "Daily message limit reached — resets tomorrow (UTC)."}
          </div>
        )}

        {composer}
      </footer>
    </>
  );
}
