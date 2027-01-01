"use client";

import { memo, useState } from "react";
import { AgentSteps } from "@/components/chat/AgentSteps";
import { MarkdownMessage } from "@/components/chat/MarkdownMessage";
import { PencilIcon } from "@/components/ui/icons";
import type { ChatMessage } from "@/types/chat";

interface ChatMessagesProps {
  messages: ChatMessage[];
  animate?: boolean;
  onEditMessage?: (index: number, nextContent: string) => void;
}

// Shared conversation renderer used by both the live chat page and read-only share page.
// Memoized so typing in the composer does not re-render Markdown for every message.
export const ChatMessages = memo(function ChatMessages({
  messages,
  animate = false,
  onEditMessage,
}: ChatMessagesProps) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const rowClass = animate ? "animate-message-in" : "";

  function startEdit(index: number, currentContent: string) {
    setEditingIndex(index);
    setDraft(currentContent);
  }

  function cancelEdit() {
    setEditingIndex(null);
    setDraft("");
  }

  function submitEdit(index: number) {
    const trimmed = draft.trim();
    if (!trimmed || !onEditMessage) return;
    cancelEdit();
    onEditMessage(index, trimmed);
  }

  return (
    <>
      {messages.map((msg, index) =>
        msg.role === "user" ? (
          <div
            key={index}
            className={`${rowClass} group flex flex-col items-end gap-1`}
          >
            {editingIndex === index ? (
              <div className="w-full max-w-[85%] rounded-2xl border border-white/15 bg-[#2a2a2a] p-3 sm:max-w-[75%]">
                <textarea
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      submitEdit(index);
                    } else if (e.key === "Escape") {
                      cancelEdit();
                    }
                  }}
                  autoFocus
                  className="w-full resize-none bg-transparent text-[16px] leading-relaxed text-white focus:outline-hidden md:text-[15px]"
                />
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="rounded-full px-3 py-1 text-xs font-medium text-[#b4b4b4] transition hover:bg-white/10 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => submitEdit(index)}
                    disabled={!draft.trim()}
                    className="rounded-full bg-white px-3.5 py-1 text-xs font-semibold text-[#0d0d0d] transition hover:bg-[#e5e5e5] disabled:opacity-50"
                  >
                    Send
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="max-w-[85%] whitespace-pre-wrap wrap-break-word rounded-3xl bg-[#303030] px-5 py-2.5 text-[16px] leading-relaxed text-[#ececec] sm:max-w-[75%] md:text-[15px]">
                  {msg.content}
                </div>
                {onEditMessage && (
                  <button
                    type="button"
                    onClick={() => startEdit(index, msg.content)}
                    title="Edit & resend"
                    aria-label="Edit and resend message"
                    className="flex size-8 items-center justify-center rounded-full text-[#8e8e8e] opacity-100 transition hover:bg-white/8 hover:text-white md:size-7 md:opacity-0 md:group-hover:opacity-100"
                  >
                    <PencilIcon className="size-4 md:size-3.5" />
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <div key={index} className={`${rowClass} flex flex-col items-start`}>
            {msg.steps && msg.steps.length > 0 && (
              <AgentSteps steps={msg.steps} />
            )}
            {msg.content && (
              <MarkdownMessage content={msg.content} sources={msg.sources} />
            )}
          </div>
        )
      )}
    </>
  );
});
