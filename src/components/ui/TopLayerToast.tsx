"use client";

import { useEffect, useRef } from "react";
import { CheckIcon } from "@/components/ui/icons";

/**
 * Floating confirmation toast promoted into the browser top layer (`popover="manual"`)
 * so it remains sharp and readable above open native `<dialog>` backdrops.
 */
export function TopLayerToast({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    try {
      el.showPopover?.();
    } catch {
      // Fallback: fixed positioning still displays outside modal contexts
    }
    return () => {
      try {
        el.hidePopover?.();
      } catch {
        // Already hidden/unmounted
      }
    };
  }, [message]);

  return (
    <div
      ref={ref}
      popover="manual"
      role="status"
      aria-live="polite"
      className="animate-dialog-in fixed top-5 left-1/2 z-60 m-0 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-emerald-500/30 bg-[#1f2924] px-4 py-2.5 text-xs font-medium text-emerald-200 shadow-2xl shadow-black/60 sm:text-[13px]"
    >
      <CheckIcon className="size-4 text-emerald-400" />
      <span>{message}</span>
    </div>
  );
}
