"use client";

import { useEffect, type ReactNode } from "react";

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

// Shared confirmation dialog used for Delete chat, Clear all chats, and Log out.
// Supports backdrop click and Escape key dismissal when not actively submitting.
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
  useEffect(() => {
    if (!open || loading) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onCancel();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={() => !loading && onCancel()}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="animate-sheet-in w-full overflow-hidden rounded-t-3xl border border-white/10 bg-[#2f2f2f] p-5 shadow-2xl sm:max-w-sm sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-base font-semibold text-white">{title}</h2>
        <div className="mt-2 text-sm leading-relaxed text-[#b4b4b4]">
          {description}
        </div>
        <div className="mt-5 flex items-center justify-end gap-2 pb-[env(safe-area-inset-bottom)] sm:pb-0">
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
    </div>
  );
}
