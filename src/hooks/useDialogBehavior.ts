"use client";

import { useEffect, useRef, type RefObject } from "react";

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
 * Keeps refs/callback in internal refs so inline arrays don't re-subscribe listeners.
 */
export function useClickOutside(
  active: boolean,
  refs: RefObject<HTMLElement | null>[],
  onOutside: () => void
) {
  const refsRef = useRef(refs);
  const onOutsideRef = useRef(onOutside);

  useEffect(() => {
    refsRef.current = refs;
    onOutsideRef.current = onOutside;
  });

  useEffect(() => {
    if (!active) return;
    function handleMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      const inside = refsRef.current.some((ref) =>
        ref.current?.contains(target)
      );
      if (!inside) onOutsideRef.current();
    }
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [active]);
}
