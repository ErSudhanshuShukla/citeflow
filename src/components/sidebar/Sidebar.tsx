"use client";

import { memo } from "react";
import { signIn } from "next-auth/react";
import { AuthButton, GoogleIcon } from "@/components/auth/AuthButton";
import { CiteFlowLogo } from "@/components/ui/CiteFlowLogo";
import { SidebarChatList } from "@/components/sidebar/SidebarChatList";
import { SidebarRail } from "@/components/sidebar/SidebarRail";
import {
  BookIcon,
  ComposeIcon,
  SearchIcon,
  ShareIcon,
  SidebarIcon,
  SparkIcon,
} from "@/components/ui/icons";
import type { ChatSummary } from "@/types/chat";

interface SidebarProps {
  isSignedIn: boolean;
  authLoading: boolean;
  mobileOpen: boolean;
  desktopOpen: boolean;
  ready: boolean;
  chats: ChatSummary[];
  chatsLoading: boolean;
  activeChatId: string | null;
  onCloseMobile: () => void;
  onToggleDesktop: () => void;
  onNewChat: () => void;
  onOpenSearch: () => void;
  onSelectChat: (chatId: string) => void;
  onRenameChat: (chatId: string, title: string) => Promise<void>;
  onTogglePinChat: (chatId: string, isPinned: boolean) => Promise<void>;
  onShareChat: (chat: ChatSummary) => void;
  onRequestDeleteChat: (chat: ChatSummary) => void;
  onOpenSharedLinks: () => void;
  onOpenDocuments: () => void;
  onOpenMemory: () => void;
  onRequestClearAll: () => void;
  onRequestDeleteAccount: () => void;
  onRequestLogout: () => void;
}

// Single-container sidebar: smooth drawer on mobile, smooth 260px <-> 56px rail on desktop
export const Sidebar = memo(function Sidebar({
  isSignedIn,
  authLoading,
  mobileOpen,
  desktopOpen,
  ready,
  chats,
  chatsLoading,
  activeChatId,
  onCloseMobile,
  onToggleDesktop,
  onNewChat,
  onOpenSearch,
  onSelectChat,
  onRenameChat,
  onTogglePinChat,
  onShareChat,
  onRequestDeleteChat,
  onOpenSharedLinks,
  onOpenDocuments,
  onOpenMemory,
  onRequestClearAll,
  onRequestDeleteAccount,
  onRequestLogout,
}: SidebarProps) {
  return (
    <>
      <div
        className={`fixed inset-0 z-30 bg-black/60 backdrop-blur-[1px] transition-opacity duration-300 ease-out md:hidden ${
          mobileOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />

      <aside
        className={`sidebar-ease fixed inset-y-0 left-0 z-40 flex w-[82vw] max-w-75 shrink-0 flex-col border-r border-white/6 bg-[#171717] transition-[transform,width] duration-250 md:relative md:inset-auto md:max-w-none md:translate-x-0 ${
          ready ? "md:flex" : "md:hidden"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full"} ${
          desktopOpen ? "md:w-65" : "md:w-14"
        }`}
      >
        <SidebarRail
          visible={!desktopOpen}
          isSignedIn={isSignedIn}
          authLoading={authLoading}
          chats={chats}
          activeChatId={activeChatId}
          onExpand={onToggleDesktop}
          onNewChat={onNewChat}
          onOpenSearch={onOpenSearch}
          onSelectChat={onSelectChat}
          onOpenSharedLinks={onOpenSharedLinks}
          onOpenDocuments={onOpenDocuments}
          onOpenMemory={onOpenMemory}
          onRequestClearAll={onRequestClearAll}
          onRequestDeleteAccount={onRequestDeleteAccount}
          onRequestLogout={onRequestLogout}
        />

        <div
          className={`flex h-full w-full flex-col transition-opacity md:w-65 md:overflow-hidden ${
            desktopOpen
              ? "md:opacity-100 md:delay-75 md:duration-150"
              : "md:pointer-events-none md:opacity-0 md:duration-75"
          }`}
        >
          {/* Header */}
          <div className="flex h-16 items-center justify-between px-4 md:h-14 md:px-3">
            <div className="flex items-center gap-2 md:px-1.5">
              <CiteFlowLogo className="size-6 text-white md:size-5" />
              <span className="text-[20px] font-bold tracking-tight text-white md:text-[16px] md:font-semibold">
                CiteFlow
              </span>
            </div>

            <div className="flex items-center gap-1">
              {isSignedIn && (
                <button
                  type="button"
                  onClick={onOpenSearch}
                  title="Search chats (Ctrl+K)"
                  aria-label="Search chats"
                  className="flex size-10 items-center justify-center rounded-full bg-white/8 text-white transition hover:bg-white/14 md:size-8 md:rounded-lg md:bg-transparent md:text-[#b4b4b4] md:hover:bg-white/8"
                >
                  <SearchIcon />
                </button>
              )}

              <button
                type="button"
                onClick={onToggleDesktop}
                title="Close sidebar"
                aria-label="Collapse sidebar"
                className="hidden size-8 items-center justify-center rounded-lg text-[#b4b4b4] transition hover:bg-white/8 hover:text-white md:flex"
              >
                <SidebarIcon />
              </button>
            </div>
          </div>

          {/* Primary sidebar actions */}
          <div className="flex flex-col gap-1 px-3 md:px-2.5">
            <button
              type="button"
              onClick={onNewChat}
              className="hidden w-full items-center gap-2.5 rounded-xl bg-white/8 px-3 py-2.5 text-sm font-medium text-white transition hover:bg-white/12 md:flex"
            >
              <ComposeIcon className="size-4.5 text-[#ececec]" />
              <span>New chat</span>
            </button>

            {isSignedIn && (
              <>
                <button
                  type="button"
                  onClick={onOpenDocuments}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-[#d4d4d4] transition hover:bg-white/8 hover:text-white md:gap-2.5 md:py-2 md:text-sm"
                >
                  <BookIcon className="size-5 text-[#b4b4b4] md:size-4" />
                  <span>Knowledge</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenMemory}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-[#d4d4d4] transition hover:bg-white/8 hover:text-white md:gap-2.5 md:py-2 md:text-sm"
                >
                  <SparkIcon className="size-5 text-[#b4b4b4] md:size-4" />
                  <span>Memory</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSharedLinks}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-[#d4d4d4] transition hover:bg-white/8 hover:text-white md:gap-2.5 md:py-2 md:text-sm"
                >
                  <ShareIcon className="size-5 text-[#b4b4b4] md:size-4" />
                  <span>Shared links</span>
                </button>
              </>
            )}
          </div>

          {/* Recents list */}
          <div className="scrollbar-thin mt-2 flex-1 overflow-y-auto px-3 md:mt-5 md:px-2.5">
            <div className="mb-3 h-px bg-white/8 md:hidden" />

            <SidebarChatList
              isSignedIn={isSignedIn}
              chats={chats}
              loading={chatsLoading}
              activeChatId={activeChatId}
              onSelectChat={onSelectChat}
              onRenameChat={onRenameChat}
              onTogglePinChat={onTogglePinChat}
              onShareChat={onShareChat}
              onRequestDeleteChat={onRequestDeleteChat}
            />
          </div>

          {/* Footer */}
          <div className="border-t border-white/6 px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 md:p-2">
            {authLoading ? (
              <div className="flex items-center gap-2.5 px-2 py-2">
                <div className="size-8 shrink-0 animate-pulse rounded-full bg-white/10" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="h-3.5 w-28 animate-pulse rounded bg-white/8" />
                  <div className="h-2.5 w-12 animate-pulse rounded bg-white/5" />
                </div>
              </div>
            ) : isSignedIn ? (
              <>
                <div className="flex items-center justify-between gap-3 md:hidden">
                  <button
                    type="button"
                    onClick={onNewChat}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-[#3b82f6] px-5 text-[15px] font-medium text-white shadow-lg shadow-blue-500/20 transition hover:bg-[#2563eb] active:scale-[0.98]"
                  >
                    <ComposeIcon />
                    <span>Chat</span>
                  </button>
                  <AuthButton
                    variant="rail"
                    align="right"
                    onClearAllChats={onRequestClearAll}
                    onDeleteAccount={onRequestDeleteAccount}
                    onLogout={onRequestLogout}
                  />
                </div>

                <div className="hidden md:block">
                  <AuthButton
                    variant="sidebar"
                    onClearAllChats={onRequestClearAll}
                    onDeleteAccount={onRequestDeleteAccount}
                    onLogout={onRequestLogout}
                  />
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => signIn("google")}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-medium text-[#0d0d0d] transition hover:bg-[#e5e5e5] md:h-10 md:rounded-lg"
              >
                <GoogleIcon className="size-4" />
                Continue with Google
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
});
