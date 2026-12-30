"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { signIn } from "next-auth/react";
import { AuthButton, GoogleIcon } from "@/components/AuthButton";
import { CiteFlowLogo } from "@/components/CiteFlowLogo";
import {
  BookIcon,
  ChatBubbleIcon,
  ComposeIcon,
  SearchIcon,
  ShareIcon,
  SidebarIcon,
  SparkIcon,
} from "@/components/icons";
import type { ChatSummary } from "@/types/chat";

interface SidebarRailProps {
  visible: boolean;
  isSignedIn: boolean;
  authLoading: boolean;
  chats: ChatSummary[];
  activeChatId: string | null;
  onExpand: () => void;
  onNewChat: () => void;
  onOpenSearch: () => void;
  onSelectChat: (chatId: string) => void;
  onOpenSharedLinks: () => void;
  onOpenDocuments: () => void;
  onOpenMemory: () => void;
  onRequestClearAll: () => void;
  onRequestDeleteAccount: () => void;
  onRequestLogout: () => void;
}

export function SidebarRail({
  visible,
  isSignedIn,
  authLoading,
  chats,
  activeChatId,
  onExpand,
  onNewChat,
  onOpenSearch,
  onSelectChat,
  onOpenSharedLinks,
  onOpenDocuments,
  onOpenMemory,
  onRequestClearAll,
  onRequestDeleteAccount,
  onRequestLogout,
}: SidebarRailProps) {
  const [recentsOpen, setRecentsOpen] = useState(false);
  const recentsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!recentsOpen) return;
    function handleOutside(event: MouseEvent) {
      if (
        recentsRef.current &&
        !recentsRef.current.contains(event.target as Node)
      ) {
        setRecentsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [recentsOpen]);

  return (
    <nav
      aria-label="Quick navigation"
      className={`hidden h-full w-14 flex-col items-center justify-between py-3 transition-opacity md:absolute md:inset-y-0 md:left-0 md:z-10 md:flex ${
        visible
          ? "opacity-100 delay-75 duration-150"
          : "pointer-events-none opacity-0 duration-75"
      }`}
    >
      <div className="flex w-14 flex-col items-center gap-2">
        <RailButton
          label="Toggle sidebar"
          onClick={onExpand}
          className="text-white hover:bg-white/10"
        >
          <CiteFlowLogo className="size-6 transition-all duration-150 group-hover:scale-90 group-hover:opacity-0" />
          <SidebarIcon className="absolute size-4.5 scale-90 opacity-0 transition-all duration-150 group-hover:scale-100 group-hover:opacity-100" />
        </RailButton>

        <RailButton
          label="New chat"
          onClick={onNewChat}
          className="mt-1 bg-white/8 text-[#ececec] hover:bg-white/14"
        >
          <ComposeIcon />
        </RailButton>

        {isSignedIn && (
          <>
            <RailButton
              label="Search chats"
              onClick={onOpenSearch}
              className="text-[#b4b4b4] hover:bg-white/8 hover:text-white"
            >
              <SearchIcon />
            </RailButton>

            <div className="relative" ref={recentsRef}>
              <RailButton
                label="Recents"
                hideTooltip={recentsOpen}
                onClick={() => setRecentsOpen((prev) => !prev)}
                className={
                  recentsOpen
                    ? "bg-white/12 text-white"
                    : "text-[#b4b4b4] hover:bg-white/8 hover:text-white"
                }
              >
                <ChatBubbleIcon />
              </RailButton>

              {recentsOpen && (
                <div className="animate-dialog-in scrollbar-thin absolute left-full top-0 z-50 ml-3 flex max-h-95 w-65 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#2f2f2f] p-2 shadow-2xl shadow-black/60">
                  <p className="px-3 pb-1.5 pt-1 text-xs font-medium text-[#9b9b9b]">
                    Recents
                  </p>
                  <div className="scrollbar-thin flex-1 overflow-y-auto">
                    {chats.length === 0 ? (
                      <p className="px-3 py-4 text-xs text-[#8e8e8e]">
                        No saved chats yet.
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-0.5">
                        {chats.map((chat) => (
                          <li key={chat.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setRecentsOpen(false);
                                onSelectChat(chat.id);
                              }}
                              className={`w-full truncate rounded-xl px-3 py-2 text-left text-[13.5px] transition duration-150 ${
                                chat.id === activeChatId
                                  ? "bg-white/12 text-white"
                                  : "text-[#ececec] hover:bg-white/8"
                              }`}
                              title={chat.title}
                            >
                              {chat.title}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="my-1 h-px w-6 bg-white/10" aria-hidden="true" />

            <RailButton
              label="Knowledge"
              onClick={onOpenDocuments}
              className="text-[#b4b4b4] hover:bg-white/8 hover:text-white"
            >
              <BookIcon className="size-4.25" />
            </RailButton>

            <RailButton
              label="Memory"
              onClick={onOpenMemory}
              className="text-[#b4b4b4] hover:bg-white/8 hover:text-white"
            >
              <SparkIcon className="size-4.25" />
            </RailButton>

            <RailButton
              label="Shared links"
              onClick={onOpenSharedLinks}
              className="text-[#b4b4b4] hover:bg-white/8 hover:text-white"
            >
              <ShareIcon className="size-4.25" />
            </RailButton>
          </>
        )}
      </div>

      <div className="flex w-14 flex-col items-center">
        {authLoading ? (
          <div className="size-8 animate-pulse rounded-full bg-white/10" />
        ) : isSignedIn ? (
          <AuthButton
            variant="rail"
            onClearAllChats={onRequestClearAll}
            onDeleteAccount={onRequestDeleteAccount}
            onLogout={onRequestLogout}
          />
        ) : (
          <button
            type="button"
            onClick={() => signIn("google")}
            title="Log in"
            aria-label="Log in"
            className="flex size-9 items-center justify-center rounded-full bg-white text-[#0d0d0d] transition duration-150 hover:bg-[#e5e5e5] active:scale-95"
          >
            <GoogleIcon className="h-4 w-4" />
          </button>
        )}
      </div>
    </nav>
  );
}

function RailButton({
  label,
  hideTooltip = false,
  className = "",
  onClick,
  children,
}: {
  label: string;
  hideTooltip?: boolean;
  className?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`group relative flex size-10 items-center justify-center rounded-full transition duration-150 active:scale-95 ${className}`}
    >
      {children}
      {!hideTooltip && (
        <span className="pointer-events-none absolute left-full z-50 ml-3 -translate-x-1 whitespace-nowrap rounded-full border border-white/10 bg-[#2f2f2f] px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-xl transition-all duration-150 ease-out group-hover:translate-x-0 group-hover:opacity-100">
          {label}
        </span>
      )}
    </button>
  );
}
