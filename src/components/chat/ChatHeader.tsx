"use client";

import {
  IncognitoIcon,
  ShareIcon,
  TemporaryChatIcon,
  TwoLineMenuIcon,
} from "@/components/ui/icons";

interface ChatHeaderProps {
  isSignedIn: boolean;
  canShare: boolean;
  temporaryMode: boolean;
  onOpenMobileSidebar: () => void;
  onOpenShare: () => void;
  onToggleTemporary: () => void;
}

export function ChatHeader({
  isSignedIn,
  canShare,
  temporaryMode,
  onOpenMobileSidebar,
  onOpenShare,
  onToggleTemporary,
}: ChatHeaderProps) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between px-4 md:h-14">
      {isSignedIn ? (
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open sidebar"
          className="flex size-10 items-center justify-center rounded-full border border-white/8 bg-white/8 text-white transition hover:bg-white/14 active:scale-95 md:hidden"
        >
          <TwoLineMenuIcon className="size-5.5" />
        </button>
      ) : (
        <div className="md:hidden" />
      )}

      <div className="hidden md:block" />

      <div className="flex items-center gap-1.5">
        {canShare && (
          <button
            type="button"
            onClick={onOpenShare}
            aria-label="Create a public link"
            className="group relative flex size-10 items-center justify-center rounded-full border border-white/8 bg-white/8 text-white transition hover:bg-white/14 active:scale-95 md:size-9 md:border-transparent md:bg-transparent md:text-[#d4d4d4] md:hover:bg-white/8 md:hover:text-white"
          >
            <ShareIcon className="size-5 md:size-4.5" />
            <span className="pointer-events-none absolute right-0 top-full z-50 mt-2 hidden -translate-y-1 whitespace-nowrap rounded-full border border-white/10 bg-[#2f2f2f] px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-xl transition-all duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100 md:block">
              Create a public link
            </span>
          </button>
        )}

        {isSignedIn && (
          <button
            type="button"
            onClick={onToggleTemporary}
            title={temporaryMode ? "Exit temporary chat" : "Temporary chat"}
            aria-label="Toggle temporary chat"
            aria-pressed={temporaryMode}
            className={`flex size-10 items-center justify-center rounded-full border transition active:scale-95 md:size-9 ${
              temporaryMode
                ? "border-white/20 bg-white/14 text-white"
                : "border-white/8 bg-white/8 text-white hover:bg-white/14 md:border-transparent md:bg-transparent md:text-[#b4b4b4] md:hover:bg-white/8 md:hover:text-white"
            }`}
          >
            <TemporaryChatIcon className="size-5 md:hidden" />
            <IncognitoIcon
              filled={temporaryMode}
              className="hidden size-4.75 md:block"
            />
          </button>
        )}
      </div>
    </header>
  );
}
