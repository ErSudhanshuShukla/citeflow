"use client";

import { useState } from "react";
import {
  CheckIcon,
  CloseIcon,
  PencilIcon,
  TrashIcon,
} from "@/components/icons";
import type { ChatSummary } from "@/types/chat";

interface SidebarChatListProps {
  isSignedIn: boolean;
  chats: ChatSummary[];
  loading: boolean;
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onRenameChat: (chatId: string, title: string) => Promise<void>;
  onRequestDeleteChat: (chat: ChatSummary) => void;
}

export function SidebarChatList({
  isSignedIn,
  chats,
  loading,
  activeChatId,
  onSelectChat,
  onRenameChat,
  onRequestDeleteChat,
}: SidebarChatListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");

  function cancelEdit() {
    setEditingId(null);
    setDraftTitle("");
  }

  async function saveEdit(chatId: string) {
    const trimmed = draftTitle.trim();
    if (trimmed) await onRenameChat(chatId, trimmed);
    cancelEdit();
  }

  if (!isSignedIn) {
    return (
      <p className="px-2.5 text-xs leading-relaxed text-[#6b6b6b]">
        Sign in to save and revisit your chats.
      </p>
    );
  }

  if (loading && chats.length === 0) {
    return (
      <div className="space-y-1.5 px-1">
        <div className="h-8 animate-pulse rounded-lg bg-white/5" />
        <div className="h-8 animate-pulse rounded-lg bg-white/5" />
      </div>
    );
  }

  if (chats.length === 0) {
    return (
      <p className="px-2.5 text-xs leading-relaxed text-[#6b6b6b]">
        No saved chats yet. Start a conversation!
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-0.5">
      {chats.map((chat) => {
        const isActive = chat.id === activeChatId;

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
                <CheckIcon className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={cancelEdit}
                aria-label="Cancel rename"
                className="rounded p-1 text-[#9b9b9b] hover:bg-white/10 hover:text-white"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        }

        return (
          <li
            key={chat.id}
            className={`group flex items-center gap-1 rounded-lg pr-1 transition ${
              isActive
                ? "bg-white/10 text-white"
                : "text-[#c7c7c7] hover:bg-white/6 hover:text-white"
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectChat(chat.id)}
              className="min-w-0 flex-1 truncate px-2.5 py-2 text-left text-[13.5px]"
              title={chat.title}
            >
              {chat.title}
            </button>

            <div
              className={`flex shrink-0 items-center gap-0.5 transition ${
                isActive
                  ? "opacity-100"
                  : "opacity-100 md:opacity-0 md:group-hover:opacity-100"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setEditingId(chat.id);
                  setDraftTitle(chat.title);
                }}
                title="Rename chat"
                aria-label="Rename chat"
                className="rounded p-1 text-[#9b9b9b] transition hover:bg-white/10 hover:text-white"
              >
                <PencilIcon />
              </button>
              <button
                type="button"
                onClick={() => onRequestDeleteChat(chat)}
                title="Delete chat"
                aria-label="Delete chat"
                className="rounded p-1 text-[#9b9b9b] transition hover:bg-red-500/20 hover:text-red-300"
              >
                <TrashIcon />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
