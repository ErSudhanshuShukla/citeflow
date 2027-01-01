"use client";

import { useCallback, useRef, useState } from "react";
import { SidebarChatsSkeleton } from "@/components/ui/Skeletons";
import {
  CheckIcon,
  CloseIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PinIcon,
  ShareIcon,
  TrashIcon,
} from "@/components/ui/icons";
import { useClickOutside } from "@/hooks/useDialogBehavior";
import type { ChatSummary } from "@/types/chat";

interface SidebarChatListProps {
  isSignedIn: boolean;
  chats: ChatSummary[];
  loading: boolean;
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onRenameChat: (chatId: string, title: string) => Promise<void>;
  onTogglePinChat: (chatId: string, isPinned: boolean) => Promise<void>;
  onShareChat: (chat: ChatSummary) => void;
  onRequestDeleteChat: (chat: ChatSummary) => void;
}

type ChatSortOrder = "newest" | "oldest" | "az";

const SORT_LABELS: Record<ChatSortOrder, string> = {
  newest: "Newest",
  oldest: "Oldest",
  az: "A–Z",
};

const NEXT_SORT: Record<ChatSortOrder, ChatSortOrder> = {
  newest: "oldest",
  oldest: "az",
  az: "newest",
};

export function SidebarChatList({
  isSignedIn,
  chats,
  loading,
  activeChatId,
  onSelectChat,
  onRenameChat,
  onTogglePinChat,
  onShareChat,
  onRequestDeleteChat,
}: SidebarChatListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [menuChatId, setMenuChatId] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<ChatSortOrder>("newest");
  const menuRef = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenuChatId(null), []);

  useClickOutside(menuChatId !== null, [menuRef], closeMenu);

  function cancelEdit() {
    setEditingId(null);
    setDraftTitle("");
  }

  async function saveEdit(chatId: string) {
    const trimmed = draftTitle.trim();
    if (trimmed) await onRenameChat(chatId, trimmed);
    cancelEdit();
  }

  if (loading && chats.length === 0) return <SidebarChatsSkeleton />;

  if (!isSignedIn) {
    return (
      <p className="px-2.5 text-xs leading-relaxed text-[#6b6b6b]">
        Sign in to save and revisit your chats.
      </p>
    );
  }

  if (chats.length === 0) {
    return (
      <p className="px-2.5 text-xs leading-relaxed text-[#6b6b6b]">
        No saved chats yet. Start a conversation!
      </p>
    );
  }

  const pinnedChats = chats.filter((c) => c.isPinned);
  const recentChats = [...chats.filter((c) => !c.isPinned)].sort((a, b) => {
    if (sortOrder === "az") return a.title.localeCompare(b.title);
    const diff =
      new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
    return sortOrder === "oldest" ? diff : -diff;
  });

  function renderItems(items: ChatSummary[]) {
    return (
      <ul className="flex flex-col gap-0.5">
        {items.map((chat) => {
          const isActive = chat.id === activeChatId;
          const isMenuOpen = chat.id === menuChatId;

          if (chat.id === editingId) {
            return (
              <li
                key={chat.id}
                className="flex items-center gap-1 rounded-lg bg-white/8 px-2 py-1.5"
              >
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      saveEdit(chat.id);
                    } else if (e.key === "Escape") {
                      cancelEdit();
                    }
                  }}
                  autoFocus
                  maxLength={100}
                  className="min-w-0 flex-1 bg-transparent text-sm text-white focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => saveEdit(chat.id)}
                  aria-label="Save title"
                  className="rounded p-1 text-emerald-400 hover:bg-white/10"
                >
                  <CheckIcon className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={cancelEdit}
                  aria-label="Cancel rename"
                  className="rounded p-1 text-[#9b9b9b] hover:bg-white/10 hover:text-white"
                >
                  <CloseIcon className="size-3.5" />
                </button>
              </li>
            );
          }

          return (
            <li
              key={`${chat.id}-${chat.isPinned ? "pin" : "rec"}`}
              className={`animate-message-in group relative flex items-center gap-1 rounded-lg pr-1.5 transition-all duration-200 ease-out ${
                isActive || isMenuOpen
                  ? "bg-white/10 text-white"
                  : "text-[#c7c7c7] hover:bg-white/6 hover:text-white"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectChat(chat.id)}
                className="min-w-0 flex-1 truncate px-2.5 py-2.5 text-left text-[15px] md:py-2 md:text-[13.5px]"
                title={chat.title}
              >
                {chat.title}
              </button>

              {/* Two clean icons matching ChatGPT: Pin + 3-dot menu */}
              <div
                className={`flex shrink-0 items-center gap-0.5 transition ${
                  isActive || chat.isPinned || isMenuOpen
                    ? "opacity-100"
                    : "opacity-100 md:opacity-0 md:group-hover:opacity-100"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onTogglePinChat(chat.id, !chat.isPinned)}
                  title={chat.isPinned ? "Unpin chat" : "Pin chat"}
                  aria-label={chat.isPinned ? "Unpin chat" : "Pin chat"}
                  className={`flex size-8 items-center justify-center rounded-md transition-all duration-200 active:scale-90 md:size-7 ${
                    chat.isPinned
                      ? "text-sky-400 hover:bg-white/10 hover:text-sky-300"
                      : "text-[#9b9b9b] hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <PinIcon
                    filled={chat.isPinned}
                    className={`size-4 transition-transform duration-200 ease-out md:size-3.5 ${
                      chat.isPinned ? "scale-110 -rotate-12" : "scale-100 rotate-0"
                    }`}
                  />
                </button>

                <div
                  className="relative"
                  ref={isMenuOpen ? menuRef : undefined}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setMenuChatId((prev) => (prev === chat.id ? null : chat.id))
                    }
                    title="More options"
                    aria-label="More options"
                    aria-expanded={isMenuOpen}
                    className="flex size-8 items-center justify-center rounded-md text-[#9b9b9b] transition hover:bg-white/10 hover:text-white md:size-7"
                  >
                    <MoreHorizontalIcon className="size-4.5 md:size-4" />
                  </button>

                  {isMenuOpen && (
                    <div className="animate-dialog-in absolute right-0 top-full z-50 mt-1 w-40 rounded-xl border border-white/10 bg-[#2f2f2f] p-1 shadow-2xl shadow-black/60">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuChatId(null);
                          onShareChat(chat);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#ececec] transition hover:bg-white/8"
                      >
                        <ShareIcon className="size-3.5 text-[#b4b4b4]" />
                        <span>Share</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMenuChatId(null);
                          setEditingId(chat.id);
                          setDraftTitle(chat.title);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#ececec] transition hover:bg-white/8"
                      >
                        <PencilIcon className="size-3.5 text-[#b4b4b4]" />
                        <span>Rename</span>
                      </button>

                      <div className="my-1 h-px bg-white/8" />

                      <button
                        type="button"
                        onClick={() => {
                          setMenuChatId(null);
                          onRequestDeleteChat(chat);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-red-300 transition hover:bg-red-500/15 hover:text-red-200"
                      >
                        <TrashIcon className="size-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {pinnedChats.length > 0 && (
        <div>
          <p className="mb-1.5 px-2.5 text-[13px] font-medium text-[#8e8e8e] md:text-xs">
            Pinned
          </p>
          {renderItems(pinnedChats)}
        </div>
      )}

      {recentChats.length > 0 && (
        <div>
          <div className="mb-1.5 flex items-center justify-between px-2.5">
            <p className="text-[13px] font-medium text-[#8e8e8e] md:text-xs">Recents</p>
            {recentChats.length > 1 && (
              <button
                type="button"
                onClick={() => setSortOrder((prev) => NEXT_SORT[prev])}
                title="Click to cycle sort order"
                aria-label={`Sort chats: ${SORT_LABELS[sortOrder]}`}
                className="rounded-full px-2 py-0.5 text-[11px] font-medium text-[#9b9b9b] transition hover:bg-white/8 hover:text-white active:scale-95"
              >
                {SORT_LABELS[sortOrder]}
              </button>
            )}
          </div>
          {renderItems(recentChats)}
        </div>
      )}
    </div>
  );
}
