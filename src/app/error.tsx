"use client";

import { useEffect } from "react";
import Link from "next/link";
import { CiteFlowLogo } from "@/components/ui/CiteFlowLogo";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App error boundary:", error);
  }, [error]);

  return (
    <main className="animate-fade-in flex min-h-dvh flex-col items-center justify-center bg-[#212121] px-4 text-center text-[#ececec]">
      <CiteFlowLogo className="mb-5 size-12 text-white" />
      <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
        Something went wrong
      </h1>
      <p className="mt-2.5 max-w-sm text-sm leading-relaxed text-[#9b9b9b]">
        An unexpected error occurred while loading CiteFlow. You can try again
        or return to the home screen.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-full bg-white px-6 py-2.5 text-sm font-medium text-[#0d0d0d] transition hover:bg-[#e5e5e5] active:scale-[0.98]"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-full border border-white/15 px-6 py-2.5 text-sm font-medium text-[#ececec] transition hover:bg-white/8 active:scale-[0.98]"
        >
          Go home
        </Link>
      </div>
    </main>
  );
}
