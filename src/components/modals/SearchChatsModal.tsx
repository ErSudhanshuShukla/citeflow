"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChatBubbleIcon,
  CloseIcon,
  ComposeIcon,
  SearchIcon,
} from "@/components/ui/icons";
import type { ChatSummary } from "@/types/chat";

interface SearchChatsModalProps {
  open: boolean;
  chats: ChatSummary[];
  onClose: () => void;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
}

export function SearchChatsModal({
  open,
  chats,
  onClose,
  onSelectChat,
  onNewChat,
}: SearchChatsModalProps) {
  const [query, setQuery] = useState("");
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed
    ? chats.filter((chat) => chat.title.toLowerCase().includes(trimmed))
    : chats;

  return (
    <dialog
      ref={dialogRef}
      aria-label="Search chats"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="animate-fade-in fixed inset-0 z-50 m-0 flex h-full max-h-none w-full max-w-none items-start justify-center bg-transparent px-3 pt-[12vh] backdrop:bg-black/70 backdrop:backdrop-blur-xs sm:px-4"
    >
      <div
        className="animate-dialog-in flex max-h-[72dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#2f2f2f] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search input header */}
        <div className="flex items-center gap-3 border-b border-white/8 px-4 py-3.5">
          <SearchIcon className="size-5 shrink-0 text-[#9b9b9b] md:size-4.5" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats..."
            className="flex-1 bg-transparent text-[16px] text-white placeholder-[#9b9b9b] focus:outline-hidden md:text-[15px]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="flex size-8 items-center justify-center rounded-lg text-[#9b9b9b] transition hover:bg-white/10 hover:text-white md:size-7"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Results */}
        <div className="scrollbar-thin flex-1 overflow-y-auto p-2">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[15px] text-[#ececec] transition hover:bg-white/8 md:py-2.5 md:text-sm"
          >
            <ComposeIcon className="size-5 shrink-0 text-[#b4b4b4] md:size-4.5" />
            <span>New chat</span>
          </button>

          <p className="px-3 pb-1.5 pt-3 text-[13px] font-medium text-[#8e8e8e] md:text-xs">
            {trimmed ? "Results" : "Recents"}
          </p>

          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-[#8e8e8e]">
              {trimmed
                ? `No chats matching "${query.trim()}".`
                : "No saved chats yet."}
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {filtered.map((chat) => (
                <li key={chat.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectChat(chat.id);
                      onClose();
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[15px] text-[#e0e0e0] transition hover:bg-white/8 hover:text-white md:py-2.5 md:text-sm"
                  >
                    <ChatBubbleIcon className="size-4.5 shrink-0 text-[#8e8e8e] md:size-4" />
                    <span className="min-w-0 flex-1 truncate">{chat.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  );
}
