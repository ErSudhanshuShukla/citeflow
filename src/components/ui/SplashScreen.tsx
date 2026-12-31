"use client";

import { useEffect, useState } from "react";
import { CiteFlowLogo } from "@/components/ui/CiteFlowLogo";

const SPLASH_KEY = "citeflow_splash_seen";

// Brief branded splash screen shown once per browser tab session on first open.
export function SplashScreen() {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SPLASH_KEY)) return;
      sessionStorage.setItem(SPLASH_KEY, "1");
    } catch {
      return;
    }

    const showId = requestAnimationFrame(() => setVisible(true));
    const fadeTimer = setTimeout(() => setFading(true), 650);
    const hideTimer = setTimeout(() => setVisible(false), 1000);

    return () => {
      cancelAnimationFrame(showId);
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-100 flex flex-col items-center justify-center bg-black transition-opacity duration-350 ease-out md:bg-[#171717] ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="flex flex-col items-center gap-4">
        <div className="animate-dialog-in flex size-16 items-center justify-center rounded-2xl bg-white/6 ring-1 ring-white/10">
          <CiteFlowLogo className="size-9 text-white" />
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-xl font-semibold tracking-tight text-white">
            CiteFlow
          </span>
          <div className="h-0.5 w-16 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-white/70" />
          </div>
        </div>
      </div>
    </div>
  );
}
