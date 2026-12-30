"use client";

import { useEffect, useState, type SubmitEvent } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  CloseIcon,
  PlusIcon,
  SparkIcon,
  TrashIcon,
} from "@/components/icons";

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

  useEffect(() => {
    if (!open || pendingDelete || clearAllOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, pendingDelete, clearAllOpen, onClose]);

  if (!open) return null;

  const loading = !loaded;

  async function handleAdd(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const content = input.trim();
    if (!content || saving) return;
    setError(null);
    setSaving(true);

    try {
      const res = await fetch("/api/user/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        memory?: MemoryItem;
        error?: string;
      };
      if (!res.ok || !data.memory) {
        throw new Error(data.error || "Failed to save memory.");
      }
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
      const res = await fetch(
        `/api/user/memory?id=${encodeURIComponent(pendingDelete.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Failed to remove memory.");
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
      const res = await fetch("/api/user/memory?all=true", {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to clear memories.");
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
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="User memory"
    >
      <div
        className="animate-sheet-in flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#212121] p-5 shadow-2xl will-change-[transform,opacity] sm:max-w-lg sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-full bg-white/8 text-white">
              <SparkIcon className="size-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Memory</h2>
              <p className="text-xs text-[#9b9b9b]">
                {memories.length} of {limit} memories used · Up to 200
                characters each
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close memory modal"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-[#b4b4b4] transition hover:bg-white/10 hover:text-white"
          >
            <CloseIcon />
          </button>
        </div>

        <form onSubmit={handleAdd} className="mt-4 flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. I prefer TypeScript and concise answers"
            maxLength={200}
            className="flex-1 rounded-xl border border-white/10 bg-[#171717] px-3.5 py-2 text-sm text-white placeholder-[#8e8e8e] focus:border-white/25 focus:outline-hidden"
          />
          <button
            type="submit"
            disabled={saving || input.trim().length < 3}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#0d0d0d] transition hover:bg-[#e5e5e5] active:scale-95 disabled:opacity-50"
          >
            {!saving && <PlusIcon className="size-3.5" />}
            <span>{saving ? "Saving..." : "Add"}</span>
          </button>
        </form>

        <div className="mt-4 h-48 overflow-hidden border-t border-white/8 pt-3">
          {loading ? (
            <div className="space-y-1.5">
              <div className="h-9 animate-pulse rounded-lg bg-white/6" />
              <div className="h-9 animate-pulse rounded-lg bg-white/5" />
            </div>
          ) : memories.length === 0 ? (
            <div className="flex h-full items-center justify-center px-4 text-center">
              <p className="text-xs text-[#8e8e8e]">
                No memories saved yet. Tell CiteFlow what to remember or add one
                above.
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

        {/* Fixed-height footer prevents modal height jump when adding/removing the first item or showing errors */}
        <div className="mt-3 flex h-7 items-center justify-between gap-2">
          <p className="truncate text-xs text-red-300">{error ?? ""}</p>
          {memories.length > 0 && (
            <button
              type="button"
              onClick={() => setClearAllOpen(true)}
              className="shrink-0 rounded-full px-3 py-1 text-xs font-medium text-red-300 transition hover:bg-red-500/15 hover:text-red-200"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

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
        description="This will permanently remove all saved facts and preferences from your account."
        confirmLabel="Clear all"
        loadingLabel="Clearing..."
        variant="danger"
        loading={clearingAll}
        onCancel={() => setClearAllOpen(false)}
        onConfirm={confirmClearAll}
      />
    </div>
  );
}
