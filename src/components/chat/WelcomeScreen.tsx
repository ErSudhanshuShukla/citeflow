"use client";

import type { ReactNode } from "react";
import { signIn } from "next-auth/react";
import { GoogleIcon } from "@/components/auth/AuthButton";
import { CiteFlowLogo } from "@/components/ui/CiteFlowLogo";
import { SparkIcon } from "@/components/ui/icons";
import { SUGGESTIONS } from "@/lib/core/greetings";

export function OfflineScreen() {
  return (
    <main className="animate-fade-in flex flex-1 flex-col items-center justify-center px-4 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-2xl border border-white/10 bg-white/6 text-[#d4d4d4]">
        <svg
          className="size-7"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 2l20 20" />
          <path d="M8.5 16.5a5 5 0 0 1 7 0" />
          <path d="M5 13a10 10 0 0 1 5.17-2.69" />
          <path d="M19 13a10 10 0 0 0-2.06-1.56" />
          <path d="M1.42 9a15.9 15.9 0 0 1 4.7-2.88" />
          <path d="M22.58 9a15.9 15.9 0 0 0-11.24-4.74" />
          <circle cx="12" cy="20" r="1" fill="currentColor" stroke="none" />
        </svg>
      </div>
      <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
        No internet connection
      </h1>
      <p className="mt-2.5 max-w-sm text-[15px] leading-relaxed text-[#9b9b9b] md:text-sm">
        Check your Wi-Fi or mobile data connection and try again.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-6 inline-flex h-11 items-center justify-center rounded-full bg-white px-6 text-[15px] font-medium text-[#0d0d0d] transition hover:bg-[#e5e5e5] active:scale-[0.98] md:h-10 md:text-sm"
      >
        Try again
      </button>
    </main>
  );
}

export function SignedOutScreen() {
  return (
    <main className="animate-fade-in flex flex-1 flex-col items-center justify-center px-4 text-center">
      <CiteFlowLogo className="mb-4 size-12 text-white" />
      <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
        What can I help with?
      </h1>
      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-[#9b9b9b] sm:text-base">
        An intelligent AI workspace for cited answers, live tools, and
        persistent memory.
      </p>
      <button
        type="button"
        onClick={() => signIn("google")}
        className="mt-7 inline-flex h-12 items-center justify-center gap-2.5 rounded-full bg-white px-7 text-[15px] font-medium text-[#0d0d0d] transition hover:bg-[#e5e5e5] active:scale-[0.98] md:h-11 md:px-6 md:text-sm"
      >
        <GoogleIcon className="size-4.5 md:size-4" />
        Continue with Google
      </button>
    </main>
  );
}

interface EmptyChatScreenProps {
  heading: string;
  subtitle: string;
  temporaryMode: boolean;
  composer: ReactNode;
  onSelectPrompt: (prompt: string) => void;
}

function SuggestionIcon({ index }: { index: number }) {
  const cls = "size-5 shrink-0 text-[#b4b4b4]";
  if (index === 1) {
    // Convert / swap arrows
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M16 3l4 4-4 4" />
        <path d="M20 7H4" />
        <path d="M8 21l-4-4 4-4" />
        <path d="M4 17h16" />
      </svg>
    );
  }
  if (index === 2) {
    // Star (GitHub stars)
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
      </svg>
    );
  }
  if (index === 3) {
    // Clock (world time)
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    );
  }
  return <SparkIcon className={cls} />;
}

export function EmptyChatScreen({
  heading,
  subtitle,
  temporaryMode,
  composer,
  onSelectPrompt,
}: EmptyChatScreenProps) {
  return (
    <main className="animate-fade-in flex min-h-0 flex-1 flex-col justify-end overflow-y-auto px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:items-center md:justify-center md:pb-10">
      <div
        className={`flex min-h-0 flex-col items-center justify-end px-2 text-center md:flex-none md:justify-center md:px-0 md:pb-0 ${
          temporaryMode ? "pb-10" : "pb-10 [@media(max-height:560px)]:pb-6"
        }`}
      >
        <h1 className="text-[26px] font-semibold tracking-tight text-white md:mb-1.5 md:text-3xl">
          {heading}
        </h1>
        <p className="mx-auto mt-2 max-w-xs text-[15px] text-[#9b9b9b] md:mb-6 md:mt-0 md:max-w-md md:text-sm">
          {subtitle}
        </p>
      </div>

      {!temporaryMode && (
        <div className="mb-6 flex flex-col gap-3.5 md:hidden [@media(max-height:560px)]:hidden">
          {SUGGESTIONS.map((prompt, index) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onSelectPrompt(prompt)}
              className="flex items-center gap-3.5 px-1 py-1 text-left text-[16px] text-[#e5e5e5] transition active:opacity-70"
            >
              <SuggestionIcon index={index} />
              <span className="truncate">{prompt}</span>
            </button>
          ))}
        </div>
      )}

      {composer}

      {!temporaryMode && (
        <div className="mt-4 hidden max-w-3xl flex-wrap justify-center gap-2 md:flex">
          {SUGGESTIONS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onSelectPrompt(prompt)}
              className="rounded-full border border-white/10 bg-transparent px-3.5 py-2 text-[13px] text-[#b4b4b4] transition hover:bg-white/6 hover:text-[#ececec]"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
