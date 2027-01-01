"use client";

import {
  useCallback,
  useRef,
  useState,
  type SubmitEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import {
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  PaperclipIcon,
  StopIcon,
} from "@/components/ui/icons";
import { useClickOutside } from "@/hooks/useDialogBehavior";
import { FREEAI_MODELS } from "@/types/chat";

const MODEL_DESCRIPTIONS: Record<string, string> = {
  "auto/chat:free": "Great for everyday tasks",
  "auto/coding:free": "Optimized for code & debugging",
  "auto/reasoning:free": "Step-by-step problem solving",
};

interface ChatComposerProps {
  input: string;
  model: string;
  loading: boolean;
  disabled: boolean;
  temporaryMode: boolean;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onInputChange: (value: string) => void;
  onModelChange: (modelId: string) => void;
  onSubmit: (e: SubmitEvent<HTMLFormElement>) => void;
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onStop: () => void;
  onOpenDocuments?: () => void;
  dailyUsage?: { remaining: number; limit: number } | null;
}

export function ChatComposer({
  input,
  model,
  loading,
  disabled,
  temporaryMode,
  textareaRef,
  onInputChange,
  onModelChange,
  onSubmit,
  onKeyDown,
  onStop,
  onOpenDocuments,
  dailyUsage,
}: ChatComposerProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [quotaOpen, setQuotaOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const quotaRef = useRef<HTMLDivElement>(null);

  const activeModel =
    FREEAI_MODELS.find((m) => m.id === model) ?? FREEAI_MODELS[0];
  const shortLabel = activeModel.label.replace(" (Fast)", "");

  const closeMenus = useCallback(() => {
    setMenuOpen(false);
    setQuotaOpen(false);
  }, []);
  useClickOutside(menuOpen || quotaOpen, [menuRef, quotaRef], closeMenus);

  return (
    <form onSubmit={onSubmit} className="mx-auto w-full max-w-3xl">
      <div className="flex flex-col gap-1.5 rounded-3xl border border-white/10 bg-[#1f1f1f] px-4 py-2.5 shadow-lg shadow-black/30 transition focus-within:border-white/20">
        <textarea
          ref={textareaRef}
          rows={1}
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={temporaryMode ? "Temporary message" : "Ask CiteFlow"}
          disabled={loading || disabled}
          className="max-h-45 min-h-7 w-full resize-none bg-transparent py-1 text-[16px] leading-6 text-[#ececec] placeholder-[#9b9b9b] focus:outline-hidden disabled:opacity-50 md:text-[15px]"
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {onOpenDocuments && (
              <button
                type="button"
                onClick={onOpenDocuments}
                aria-label="Upload PDF or notes"
                title="Upload PDF or notes"
                className="flex size-9 items-center justify-center rounded-full text-[#b4b4b4] transition duration-150 hover:bg-white/10 hover:text-white active:scale-95 md:size-8"
              >
                <PaperclipIcon className="size-4.5 md:size-4" />
              </button>
            )}
            {dailyUsage && (
              <div className="relative" ref={quotaRef}>
                <button
                  type="button"
                  onClick={() => setQuotaOpen((prev) => !prev)}
                  aria-label="View daily message limit"
                  aria-expanded={quotaOpen}
                  className={`flex h-9 items-center gap-1 rounded-full border border-white/8 bg-white/6 px-3 text-[13px] font-medium tabular-nums transition duration-150 hover:bg-white/12 hover:text-white active:scale-95 md:h-8 md:px-2.5 md:text-xs ${
                    dailyUsage.remaining <= 5
                      ? "text-amber-300"
                      : "text-[#d4d4d4]"
                  }`}
                >
                  <span>
                    {dailyUsage.remaining}/{dailyUsage.limit}
                  </span>
                  <ChevronDownIcon
                    className={`size-4 text-[#9b9b9b] transition-transform duration-150 md:size-3.5 ${
                      quotaOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {quotaOpen && (
                  <div className="animate-dialog-in absolute bottom-full left-0 z-50 mb-2 w-60 rounded-2xl border border-white/10 bg-[#2f2f2f] p-3.5 shadow-2xl shadow-black/60">
                    <div className="flex items-center justify-between text-[13px] font-medium text-[#ececec]">
                      <span>Daily messages</span>
                      <span className="tabular-nums">
                        {dailyUsage.remaining}/{dailyUsage.limit}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#9b9b9b]">
                      {dailyUsage.remaining} of {dailyUsage.limit} messages left
                      today
                    </p>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          dailyUsage.remaining <= 5
                            ? "bg-amber-400"
                            : "bg-emerald-400"
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              0,
                              (dailyUsage.remaining /
                                Math.max(1, dailyUsage.limit)) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                    <div className="my-2.5 h-px bg-white/8" />
                    <p className="text-[11px] text-[#9b9b9b]">
                      Resets daily at 00:00 UTC
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
          {/* Antigravity-style inline model selector */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Select AI model"
              aria-expanded={menuOpen}
              className="flex h-9 items-center gap-1 rounded-full border border-white/8 bg-white/6 px-3 text-[13px] font-medium text-[#d4d4d4] transition duration-150 hover:bg-white/12 hover:text-white active:scale-95 md:h-8 md:px-2.5 md:text-xs"
            >
              <span>{shortLabel}</span>
              <ChevronDownIcon
                className={`size-4 text-[#9b9b9b] transition-transform duration-150 md:size-3.5 ${
                  menuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {menuOpen && (
              <div className="animate-dialog-in absolute bottom-full right-0 z-50 mb-2 w-60 rounded-2xl border border-white/10 bg-[#2f2f2f] p-1.5 shadow-2xl shadow-black/60">
                {FREEAI_MODELS.map((m) => {
                  const selected = m.id === model;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onModelChange(m.id);
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-white/8"
                    >
                      <div>
                        <p className="text-[13px] font-medium text-[#ececec]">
                          {m.label}
                        </p>
                        <p className="text-[11px] text-[#9b9b9b]">
                          {MODEL_DESCRIPTIONS[m.id] ?? "FreeAI model"}
                        </p>
                      </div>
                      {selected && (
                        <CheckIcon className="size-4 shrink-0 text-[#ececec]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {loading ? (
            <button
              key="stop-btn"
              type="button"
              onClick={onStop}
              aria-label="Stop generating"
              title="Stop generating"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#0d0d0d] transition hover:bg-[#e5e5e5] active:scale-95 md:size-8"
            >
              <StopIcon className="size-4 md:size-3.5" />
            </button>
          ) : (
            <button
              key="send-btn"
              type="submit"
              disabled={disabled || !input.trim()}
              aria-label="Send message"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#3b82f6] text-white transition hover:bg-[#2563eb] active:scale-95 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-[#7a7a7a] md:size-8 md:bg-white md:text-[#0d0d0d] md:hover:bg-[#e5e5e5] md:disabled:bg-[#676767] md:disabled:text-[#212121]"
            >
              <ArrowUpIcon className="size-4.5 md:size-4" />
            </button>
          )}
          </div>
        </div>
      </div>
      <p className="mt-2 text-center text-[12px] text-[#7a7a7a] md:text-[11px]">
        CiteFlow is AI and can make mistakes.
      </p>
    </form>
  );
}
