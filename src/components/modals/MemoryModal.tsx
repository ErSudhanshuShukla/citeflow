"use client";

import { useEffect, useState, type SubmitEvent } from "react";
import { ConfirmDialog } from "@/components/modals/ConfirmDialog";
import { ModalShell } from "@/components/modals/ModalShell";
import { PlusIcon, SparkIcon, TrashIcon } from "@/components/ui/icons";
import { apiJson } from "@/lib/core/apiClient";

interface MemoryItem {
  id: string;
  content: string;
  createdAt: string;
}

interface MemoryModalProps {
  open: boolean;
  onClose: () => void;
  onToast: (message: string) => void;
}

/**
 * Simple modal to view, add, remove, or clear persistent User Memory items.
 * Saved memories are injected into every new (non-temporary) chat automatically.
 */
export function MemoryModal({ open, onClose, onToast }: MemoryModalProps) {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [limit, setLimit] = useState(20);
  const [loaded, setLoaded] = useState(false);
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MemoryItem | null>(null);
  const [deletingOne, setDeletingOne] = useState(false);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    fetch("/api/user/memory")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { memories?: MemoryItem[]; limit?: number } | null) => {
        if (!cancelled && data?.memories) {
          setMemories(data.memories);
          if (typeof data.limit === "number") setLimit(data.limit);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const loading = !loaded;
  const atLimit = memories.length >= limit;

  async function handleAdd(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const content = input.trim();
    if (!content || saving || atLimit) return;
    setError(null);
    setSaving(true);

    try {
      const data = await apiJson<{ memory?: MemoryItem }>(
        "/api/user/memory",
        { method: "POST", body: JSON.stringify({ content }) },
        "Failed to save memory."
      );
      if (!data.memory) throw new Error("Failed to save memory.");
      setMemories((prev) => [...prev, data.memory!]);
      setInput("");
      onToast("Saved to memory");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save memory.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteOne() {
    if (!pendingDelete || deletingOne) return;
    setDeletingOne(true);
    try {
      await apiJson(
        `/api/user/memory?id=${encodeURIComponent(pendingDelete.id)}`,
        { method: "DELETE" },
        "Failed to remove memory."
      );
      setMemories((prev) => prev.filter((m) => m.id !== pendingDelete.id));
      onToast("Removed from memory");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setDeletingOne(false);
      setPendingDelete(null);
    }
  }

  async function confirmClearAll() {
    if (clearingAll) return;
    setClearingAll(true);
    try {
      await apiJson(
        "/api/user/memory?all=true",
        { method: "DELETE" },
        "Failed to clear memories."
      );
      setMemories([]);
      onToast("All memories cleared");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear memory.");
    } finally {
      setClearingAll(false);
      setClearAllOpen(false);
    }
  }

  return (
    <ModalShell
      open={open}
      ariaLabel="User memory"
      title="Memory"
      subtitle={`${memories.length} / ${limit} used · Max 200 chars`}
      icon={<SparkIcon className="size-4" />}
      closeLabel="Close memory modal"
      escapeEnabled={!pendingDelete && !clearAllOpen}
      onClose={onClose}
      dialogs={
        <>
          <ConfirmDialog
            open={Boolean(pendingDelete)}
            title="Delete memory?"
            description={
              <>
                Remove{" "}
                <span className="font-medium text-white">
                  &ldquo;{pendingDelete?.content}&rdquo;
                </span>{" "}
                from your saved memory?
              </>
            }
            confirmLabel="Delete"
            loadingLabel="Deleting..."
            variant="danger"
            loading={deletingOne}
            onCancel={() => setPendingDelete(null)}
            onConfirm={confirmDeleteOne}
          />

          <ConfirmDialog
            open={clearAllOpen}
            title="Clear all memories?"
            description="Delete all saved memories?"
            confirmLabel="Clear all"
            loadingLabel="Clearing..."
            variant="danger"
            loading={clearingAll}
            onCancel={() => setClearAllOpen(false)}
            onConfirm={confirmClearAll}
          />
        </>
      }
    >
      <form onSubmit={handleAdd} className="mt-4 flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={atLimit ? "Memory limit reached" : "Add a fact or preference..."}
            maxLength={200}
            disabled={atLimit}
            className="flex-1 rounded-xl border border-white/10 bg-[#171717] px-3.5 py-2 text-sm text-white placeholder-[#8e8e8e] focus:border-white/25 focus:outline-hidden disabled:cursor-not-allowed disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={saving || atLimit || input.trim().length < 3}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#0d0d0d] transition hover:bg-[#e5e5e5] active:scale-95 disabled:opacity-50"
          >
            {!saving && <PlusIcon className="size-3.5" />}
            <span>{saving ? "Saving..." : "Add"}</span>
          </button>
        </form>
        {atLimit && (
          <p className="mt-2 rounded-xl border border-amber-500/25 bg-amber-950/30 px-3 py-1.5 text-xs text-amber-200">
            Memory limit reached ({limit}/{limit}). Delete one to add more.
          </p>
        )}

        <div className="mt-4 h-48 overflow-hidden border-t border-white/8 pt-3">
          {loading ? (
            <div className="space-y-1.5">
              <div className="h-9 animate-pulse rounded-lg bg-white/6" />
              <div className="h-9 animate-pulse rounded-lg bg-white/5" />
            </div>
          ) : memories.length === 0 ? (
            <div className="flex h-full items-center justify-center px-4 text-center">
              <p className="text-xs text-[#8e8e8e]">
                No memories yet.
              </p>
            </div>
          ) : (
            <ul className="scrollbar-thin flex h-full flex-col gap-1 overflow-y-auto pr-1">
              {memories.map((mem) => (
                <li
                  key={mem.id}
                  className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 transition hover:bg-white/6"
                >
                  <p className="min-w-0 text-sm text-[#ececec]">{mem.content}</p>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(mem)}
                    aria-label="Delete memory"
                    className="flex size-7 shrink-0 items-center justify-center rounded-lg text-[#9b9b9b] transition hover:bg-red-500/15 hover:text-red-300"
                  >
                    <TrashIcon />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Stable-height footer matching SharedLinksModal revoke button design */}
        <div className="mt-4 flex min-h-10 items-center justify-between gap-3 pb-[env(safe-area-inset-bottom)] sm:pb-0">
          <p className="min-w-0 truncate text-xs text-red-300">{error ?? ""}</p>
          {memories.length > 0 && (
            <button
              type="button"
              disabled={clearingAll}
              onClick={() => setClearAllOpen(true)}
              className="shrink-0 rounded-full border border-red-500/25 bg-red-500/12 px-5 py-2 text-sm font-medium text-red-300 transition hover:bg-red-500/20 hover:text-red-200 disabled:opacity-50"
            >
              {clearingAll ? "Clearing..." : "Clear all"}
            </button>
          )}
        </div>
    </ModalShell>
  );
}
