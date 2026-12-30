import { memo } from "react";
import { MarkdownMessage } from "@/components/MarkdownMessage";
import type { ChatMessage } from "@/types/chat";

interface ChatMessagesProps {
  messages: ChatMessage[];
  animate?: boolean;
}

// Shared conversation renderer used by both the live chat page and read-only share page.
// Memoized so typing in the composer does not re-render Markdown for every message.
export const ChatMessages = memo(function ChatMessages({
  messages,
  animate = false,
}: ChatMessagesProps) {
  const rowClass = animate ? "animate-message-in" : "";

  return (
    <>
      {messages.map((msg, index) =>
        msg.role === "user" ? (
          <div key={index} className={`${rowClass} flex justify-end`}>
            <div className="max-w-[85%] whitespace-pre-wrap wrap-break-word rounded-3xl bg-[#303030] px-5 py-2.5 text-[15px] leading-relaxed text-[#ececec] sm:max-w-[75%]">
              {msg.content}
            </div>
          </div>
        ) : (
          <div key={index} className={`${rowClass} flex justify-start`}>
            <MarkdownMessage content={msg.content} />
          </div>
        )
      )}
    </>
  );
});
