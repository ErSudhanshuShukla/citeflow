"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  loadingLabel: string;
  variant?: "danger" | "default";
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

// Shared confirmation dialog built on native HTML `<dialog>` for top-layer
// backdrop, focus trapping, and built-in Escape key dismissal when idle.
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  loadingLabel,
  variant = "default",
  loading = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!loading) onCancel();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !loading) onCancel();
      }}
      className="animate-fade-in fixed inset-0 z-50 m-0 flex h-full max-h-none w-full max-w-none items-end justify-center bg-transparent p-0 backdrop:bg-black/70 backdrop:backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        className="animate-sheet-in w-full overflow-hidden rounded-t-3xl border-x border-t border-white/10 bg-[#2f2f2f] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white shadow-2xl sm:max-w-sm sm:rounded-2xl sm:border sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-[18px] font-semibold text-white md:text-base">{title}</h2>
        <div className="mt-2 text-[15px] leading-relaxed text-[#b4b4b4] md:text-sm">
          {description}
        </div>
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="rounded-full border border-white/10 px-4 py-2 text-sm text-[#d4d4d4] transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`rounded-full px-4 py-2 text-sm font-medium transition disabled:opacity-50 ${
              variant === "danger"
                ? "bg-red-600 text-white hover:bg-red-500"
                : "bg-white text-[#0d0d0d] hover:bg-[#e5e5e5]"
            }`}
          >
            {loading ? loadingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
