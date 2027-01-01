"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CloseIcon } from "@/components/ui/icons";

interface ModalShellProps {
  open: boolean;
  ariaLabel: string;
  title: string;
  subtitle?: ReactNode;
  icon?: ReactNode;
  closeLabel?: string;
  maxWidthClass?: string;
  maxHeightClass?: string;
  escapeEnabled?: boolean;
  onClose: () => void;
  children: ReactNode;
  dialogs?: ReactNode;
}

/**
 * Shared bottom-sheet (mobile) / centered-dialog (desktop) container built on
 * the native HTML `<dialog>` element for top-layer `::backdrop`, built-in
 * Escape handling, focus trapping, and screen-reader accessibility.
 */
export function ModalShell({
  open,
  ariaLabel,
  title,
  subtitle,
  icon,
  closeLabel = `Close ${ariaLabel.toLowerCase()}`,
  maxWidthClass = "sm:max-w-lg",
  maxHeightClass = "max-h-[85dvh]",
  escapeEnabled = true,
  onClose,
  children,
  dialogs,
}: ModalShellProps) {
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
      aria-label={ariaLabel}
      onCancel={(e) => {
        e.preventDefault();
        if (escapeEnabled) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="animate-fade-in fixed inset-0 z-50 m-0 flex h-full max-h-none w-full max-w-none items-end justify-center bg-transparent p-0 backdrop:bg-black/75 backdrop:backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        className={`animate-sheet-in flex ${maxHeightClass} w-full flex-col overflow-hidden rounded-t-3xl border-x border-t border-white/10 bg-[#171717] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white shadow-2xl will-change-[transform,opacity] ${maxWidthClass} sm:rounded-2xl sm:border sm:p-6`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          {icon ? (
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-full bg-white/8 text-white">
                {icon}
              </div>
              <div>
                <h2 className="text-base font-semibold text-white">{title}</h2>
                {subtitle && (
                  <p className="text-xs text-[#9b9b9b]">{subtitle}</p>
                )}
              </div>
            </div>
          ) : (
            <div>
              <h2 className="text-lg font-semibold text-white">{title}</h2>
              {subtitle && (
                <p className="mt-1.5 text-sm leading-relaxed text-[#b4b4b4]">
                  {subtitle}
                </p>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-[#b4b4b4] transition hover:bg-white/10 hover:text-white"
          >
            <CloseIcon />
          </button>
        </div>

        {children}
      </div>

      {dialogs}
    </dialog>
  );
}
