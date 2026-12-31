"use client";

import type { ReactNode } from "react";
import { signIn } from "next-auth/react";
import { GoogleIcon } from "@/components/auth/AuthButton";
import { CiteFlowLogo } from "@/components/ui/CiteFlowLogo";
import { SparkIcon } from "@/components/ui/icons";
import { SUGGESTIONS } from "@/lib/core/greetings";

export function SignedOutScreen() {
  return (
    <main className="animate-fade-in flex flex-1 flex-col items-center justify-center px-4 text-center">
      <CiteFlowLogo className="mb-4 size-12 text-white" />
      <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
        What can I help with?
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-[#9b9b9b] sm:text-base">
        An intelligent AI workspace for cited answers, live tools, and
        persistent memory.
      </p>
      <button
        type="button"
        onClick={() => signIn("google")}
        className="mt-7 inline-flex h-11 items-center justify-center gap-2.5 rounded-full bg-white px-6 text-sm font-medium text-[#0d0d0d] transition hover:bg-[#e5e5e5] active:scale-[0.98]"
      >
        <GoogleIcon className="size-4" />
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

export function EmptyChatScreen({
  heading,
  subtitle,
  temporaryMode,
  composer,
  onSelectPrompt,
}: EmptyChatScreenProps) {
  return (
    <main className="animate-fade-in flex flex-1 flex-col justify-end px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:items-center md:justify-center md:pb-10">
      <div className="flex flex-1 flex-col items-center justify-center px-2 text-center md:flex-none md:px-0">
        <h1 className="text-2xl font-semibold tracking-tight text-white md:mb-1.5 md:text-3xl">
          {heading}
        </h1>
        <p className="mx-auto mt-2 max-w-xs text-sm text-[#9b9b9b] md:mb-6 md:mt-0 md:max-w-md">
          {subtitle}
        </p>
      </div>

      {!temporaryMode && (
        <div className="mb-5 flex flex-col gap-3 md:hidden">
          {SUGGESTIONS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onSelectPrompt(prompt)}
              className="flex items-center gap-3 px-1 py-1 text-left text-[15px] text-[#e5e5e5] transition active:opacity-70"
            >
              <SparkIcon className="size-4.5 shrink-0 text-[#b4b4b4]" />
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
