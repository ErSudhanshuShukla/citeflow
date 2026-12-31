"use client";

import { useEffect, type RefObject } from "react";

/**
 * Calls `onClose` when the user presses Escape while `active` is true.
 */
export function useEscapeKey(active: boolean, onClose: () => void) {
  useEffect(() => {
    if (!active) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [active, onClose]);
}

/**
 * Calls `onOutside` when a mousedown occurs outside all provided `refs`.
 */
export function useClickOutside(
  active: boolean,
  refs: RefObject<HTMLElement | null>[],
  onOutside: () => void
) {
  useEffect(() => {
    if (!active) return;
    function handleMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      const inside = refs.some((ref) => ref.current?.contains(target));
      if (!inside) onOutside();
    }
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [active, refs, onOutside]);
}
