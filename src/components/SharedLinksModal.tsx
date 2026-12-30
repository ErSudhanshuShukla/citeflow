"use client";

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CheckIcon, CloseIcon, CopyIcon, TrashIcon } from "@/components/icons";
import type { ChatSummary } from "@/types/chat";

interface SharedLinksModalProps {
  open: boolean;
  chats: ChatSummary[];
  onClose: () => void;
  onRevokeShare: (chatId: string) => Promise<void>;
  onRevokeAll: () => Promise<void>;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function SharedLinksModal({
  open,
  chats,
  onClose,
  onRevokeShare,
  onRevokeAll,
}: SharedLinksModalProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<ChatSummary | null>(null);
  const [pendingRevokeAll, setPendingRevokeAll] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);

  useEffect(() => {
    if (!open || pendingRevoke || pendingRevokeAll) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, pendingRevoke, pendingRevokeAll, onClose]);

  if (!open) return null;

  const sharedChats = chats.filter((c) => c.isShared && c.shareId);

  async function handleCopy(chat: ChatSummary) {
    if (!chat.shareId) return;
    const url = `${window.location.origin}/share/${chat.shareId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(chat.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API may fail in insecure contexts
    }
  }

  async function confirmRevokeOne() {
    if (!pendingRevoke || revokingId || revokingAll) return;
    const chatId = pendingRevoke.id;
    setRevokingId(chatId);
    try {
      await onRevokeShare(chatId);
    } finally {
      setRevokingId(null);
      setPendingRevoke(null);
    }
  }

  async function confirmRevokeAll() {
    if (revokingAll || sharedChats.length === 0) return;
    setRevokingAll(true);
    try {
      await onRevokeAll();
    } finally {
      setRevokingAll(false);
      setPendingRevokeAll(false);
    }
  }

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Shared links"
    >
      <div
        className="animate-sheet-in flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#212121] p-5 shadow-2xl sm:max-w-2xl sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Shared links</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#b4b4b4]">
              Anyone with a shared link can view the shared chat. Revoking a
              shared link stops others from viewing it. It does not delete your
              original chat.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close shared links"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-[#b4b4b4] transition hover:bg-white/10 hover:text-white"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Clean ChatGPT-style table */}
        <div className="scrollbar-thin mt-5 flex-1 overflow-auto rounded-xl border border-white/10 bg-[#171717]">
          {sharedChats.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="text-sm font-medium text-[#d4d4d4]">
                No shared links yet
              </p>
              <p className="mt-1 text-xs text-[#8e8e8e]">
                Click Share on any saved chat to create and copy a read-only
                link.
              </p>
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-[#171717] text-xs font-medium text-[#e5e5e5]">
                <tr className="border-b border-white/10">
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="hidden px-4 py-3 font-medium sm:table-cell">
                    Type
                  </th>
                  <th className="hidden px-4 py-3 font-medium sm:table-cell">
                    Date shared
                  </th>
                  <th className="w-20 px-4 py-3 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sharedChats.map((chat) => {
                  const isCopied = copiedId === chat.id;
                  const isRevoking = revokingId === chat.id || revokingAll;
                  const href = `/share/${chat.shareId}`;

                  return (
                    <tr
                      key={chat.id}
                      className="border-b border-white/8 transition last:border-b-0 hover:bg-white/4"
                    >
                      <td className="max-w-56 px-4 py-3 sm:max-w-72">
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block truncate text-[#ececec] underline decoration-white/35 underline-offset-2 transition hover:text-white hover:decoration-white"
                          title={chat.title}
                        >
                          {chat.title}
                        </a>
                        <span className="mt-0.5 block text-xs text-[#8e8e8e] sm:hidden">
                          {formatDate(chat.updatedAt)}
                        </span>
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-[#b4b4b4] sm:table-cell">
                        Chat
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-[#b4b4b4] sm:table-cell">
                        {formatDate(chat.updatedAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(chat)}
                            title={isCopied ? "Copied" : "Copy link"}
                            aria-label="Copy shared link"
                            className={`flex size-8 items-center justify-center rounded-lg transition ${
                              isCopied
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "text-[#9b9b9b] hover:bg-white/10 hover:text-white"
                            }`}
                          >
                            {isCopied ? (
                              <CheckIcon className="size-3.5" />
                            ) : (
                              <CopyIcon className="size-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isRevoking}
                            onClick={() => setPendingRevoke(chat)}
                            title="Revoke shared link"
                            aria-label="Revoke shared link"
                            className="flex size-8 items-center justify-center rounded-lg text-[#9b9b9b] transition hover:bg-red-500/15 hover:text-red-300 disabled:opacity-50"
                          >
                            <TrashIcon className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        {sharedChats.length > 0 && (
          <div className="mt-4 flex justify-end pb-[env(safe-area-inset-bottom)] sm:pb-0">
            <button
              type="button"
              disabled={revokingAll}
              onClick={() => setPendingRevokeAll(true)}
              className="rounded-full border border-red-500/25 bg-red-500/12 px-5 py-2 text-sm font-medium text-red-300 transition hover:bg-red-500/20 hover:text-red-200 disabled:opacity-50"
            >
              {revokingAll ? "Revoking..." : "Revoke all shared links"}
            </button>
          </div>
        )}
      </div>

      {/* Single link revoke confirmation */}
      <ConfirmDialog
        open={Boolean(pendingRevoke)}
        title="Revoke shared link?"
        description={
          <>
            Anyone with the link to{" "}
            <span className="font-medium text-white">
              &ldquo;{pendingRevoke?.title}&rdquo;
            </span>{" "}
            will no longer be able to view it. Your original chat will stay
            safe.
          </>
        }
        confirmLabel="Revoke"
        loadingLabel="Revoking..."
        variant="danger"
        loading={Boolean(revokingId)}
        onCancel={() => setPendingRevoke(null)}
        onConfirm={confirmRevokeOne}
      />

      {/* Revoke all confirmation */}
      <ConfirmDialog
        open={pendingRevokeAll}
        title="Revoke all shared links?"
        description="All public share links will stop working immediately. Your original chats will not be deleted."
        confirmLabel="Revoke all"
        loadingLabel="Revoking..."
        variant="danger"
        loading={revokingAll}
        onCancel={() => setPendingRevokeAll(false)}
        onConfirm={confirmRevokeAll}
      />
    </div>
  );
}
