"use client";

import { useEffect, useState } from "react";
import { CloseIcon } from "@/components/icons";

interface ShareChatModalProps {
  open: boolean;
  chatId: string | null;
  chatTitle?: string;
  onClose: () => void;
}

export function ShareChatModal({
  open,
  chatId,
  chatTitle,
  onClose,
}: ShareChatModalProps) {
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !chatId) return;
    let cancelled = false;

    async function createLink() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/chats/${chatId}/share`, {
          method: "POST",
        });
        const data = (await res.json().catch(() => ({}))) as {
          shareUrl?: string;
          error?: string;
        };
        if (!res.ok || !data.shareUrl) {
          throw new Error(data.error || "Failed to generate share link.");
        }
        if (!cancelled) {
          setShareUrl(`${window.location.origin}${data.shareUrl}`);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to generate link."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    createLink();
    return () => {
      cancelled = true;
    };
  }, [open, chatId]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open || !chatId) return null;

  async function handleCopy() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may fail in insecure contexts
    }
  }

  async function handleRevoke() {
    if (revoking) return;
    setRevoking(true);
    setError(null);
    try {
      const res = await fetch(`/api/chats/${chatId}/share`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Failed to revoke link.");
      }
      setShareUrl(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke link.");
    } finally {
      setRevoking(false);
    }
  }

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share chat"
    >
      <div
        className="animate-sheet-in w-full overflow-hidden rounded-t-3xl border border-white/10 bg-[#2f2f2f] p-5 shadow-2xl sm:max-w-md sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white">Share chat</h2>
            {chatTitle && (
              <p className="mt-0.5 truncate text-xs text-[#9b9b9b]">
                {chatTitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[#9b9b9b] transition hover:bg-white/10 hover:text-white"
          >
            <CloseIcon />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#b4b4b4]">
          Anyone with this link can view a read-only copy of this conversation.
        </p>

        {loading ? (
          <div className="mt-4 h-11 animate-pulse rounded-xl bg-white/8" />
        ) : error ? (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-950/30 px-3.5 py-2.5 text-sm text-red-200">
            {error}
          </div>
        ) : shareUrl ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-[#212121] p-1.5 pl-3">
            <input
              type="text"
              readOnly
              value={shareUrl}
              className="min-w-0 flex-1 bg-transparent text-xs text-[#e0e0e0] focus:outline-hidden sm:text-[13px]"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="shrink-0 rounded-lg bg-white px-3.5 py-2 text-xs font-medium text-[#0d0d0d] transition hover:bg-[#e5e5e5]"
            >
              {copied ? "Copied!" : "Copy link"}
            </button>
          </div>
        ) : null}

        <div className="mt-5 flex items-center justify-between gap-2 pb-[env(safe-area-inset-bottom)] sm:pb-0">
          {shareUrl ? (
            <button
              type="button"
              disabled={revoking}
              onClick={handleRevoke}
              className="rounded-full px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/15 hover:text-red-200 disabled:opacity-50"
            >
              {revoking ? "Revoking..." : "Stop sharing"}
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/10 px-4 py-1.5 text-sm text-[#d4d4d4] transition hover:bg-white/10 hover:text-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
