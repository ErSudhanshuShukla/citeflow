"use client";

import type { ReactNode } from "react";
import { CloseIcon } from "@/components/icons";
import { useEscapeKey } from "@/hooks/useDialogBehavior";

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
 * Shared bottom-sheet (mobile) / centered-dialog (desktop) container used by
 * workspace modals (Knowledge, Memory, Shared links).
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
  useEscapeKey(open && escapeEnabled, onClose);

  if (!open) return null;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div
        className={`animate-sheet-in flex ${maxHeightClass} w-full flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#212121] p-5 shadow-2xl will-change-[transform,opacity] ${maxWidthClass} sm:rounded-2xl sm:p-6`}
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
    </div>
  );
}
