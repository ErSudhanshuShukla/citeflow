"use client";

import {
  useEffect,
  useState,
  type ChangeEvent,
  type DragEvent,
  type SubmitEvent,
} from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  BookIcon,
  CloseIcon,
  PaperclipIcon,
  TrashIcon,
} from "@/components/icons";
import {
  MAX_DOCUMENTS_PER_USER,
  MAX_DOCUMENT_CHARS,
  MAX_UPLOAD_BYTES,
  getAllowedUploadKind,
} from "@/lib/documentUpload";

interface DocumentSummary {
  id: string;
  title: string;
  charCount: number;
  chunkCount: number;
  updatedAt: string;
}

interface DocumentsModalProps {
  open: boolean;
  onClose: () => void;
  onToast: (message: string) => void;
}

export function DocumentsModal({
  open,
  onClose,
  onToast,
}: DocumentsModalProps) {
  const [docs, setDocs] = useState<DocumentSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<"upload" | "paste">("upload");
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DocumentSummary | null>(
    null
  );
  const [deletingOne, setDeletingOne] = useState(false);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    fetch("/api/documents")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { documents?: DocumentSummary[] } | null) => {
        if (!cancelled && data?.documents) setDocs(data.documents);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const loading = open && !loaded;

  useEffect(() => {
    if (!open || pendingDelete || clearAllOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, pendingDelete, clearAllOpen, onClose]);

  if (!open) return null;

  async function uploadFile(file: File) {
    setError(null);

    if (!getAllowedUploadKind(file.name, file.type)) {
      setError("Only .pdf, .txt, and .md files are allowed.");
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setError("File is too large. Max size is 4 MB.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => ({}))) as {
        document?: DocumentSummary;
        pageCount?: number;
        error?: string;
      };
      if (!res.ok || !data.document) {
        throw new Error(data.error || "Upload failed.");
      }

      setDocs((prev) => [data.document!, ...prev]);
      const pages = data.pageCount ? ` (${data.pageCount} pages)` : "";
      onToast(`Added to Knowledge${pages}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) uploadFile(file);
  }

  function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && !uploading) uploadFile(file);
  }

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);

    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        document?: DocumentSummary;
        error?: string;
      };
      if (!res.ok || !data.document) {
        throw new Error(data.error || "Failed to save note.");
      }

      setDocs((prev) => [data.document!, ...prev]);
      setTitle("");
      setContent("");
      onToast("Note added to Knowledge");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save note.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteOne() {
    if (!pendingDelete || deletingOne) return;
    setDeletingOne(true);
    try {
      const res = await fetch(`/api/documents/${pendingDelete.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to remove document.");
      setDocs((prev) => prev.filter((d) => d.id !== pendingDelete.id));
      onToast("Removed from Knowledge");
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
      const res = await fetch("/api/documents?all=true", {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to clear sources.");
      setDocs([]);
      onToast("All sources cleared");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear sources.");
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
      aria-label="Knowledge documents"
    >
      <div
        className="animate-sheet-in flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#212121] p-5 shadow-2xl will-change-[transform,opacity] sm:max-w-lg sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-full bg-white/8 text-white">
              <BookIcon className="size-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Knowledge</h2>
              <p className="text-xs text-[#9b9b9b]">
                {docs.length} of {MAX_DOCUMENTS_PER_USER} sources used · Up to 4
                MB per file
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close knowledge modal"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-[#b4b4b4] transition hover:bg-white/10 hover:text-white"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Simple Upload / Paste switcher */}
        <div className="mt-4 inline-flex w-fit rounded-full bg-white/6 p-0.5">
          {(["upload", "paste"] as const).map((key) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setTab(key);
                  setError(null);
                }}
                className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-white/12 text-white"
                    : "text-[#9b9b9b] hover:text-[#ececec]"
                }`}
              >
                {key === "upload" ? "Upload file" : "Paste note"}
              </button>
            );
          })}
        </div>

        {/* Active input area (fixed height to prevent layout shift across tabs) */}
        <div className="mt-3 h-48">
          {tab === "upload" ? (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`flex h-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 text-center transition ${
                dragging
                  ? "border-white/40 bg-white/10"
                  : "border-white/15 bg-[#171717] hover:border-white/25 hover:bg-white/4"
              } ${uploading ? "cursor-wait opacity-70" : "cursor-pointer"}`}
            >
              <div className="flex size-9 items-center justify-center rounded-full bg-white/8 text-[#d4d4d4]">
                <PaperclipIcon className="size-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-[#ececec]">
                  {uploading
                    ? "Processing file..."
                    : "Drop a file or click to upload"}
                </p>
                <p className="mt-0.5 text-xs text-[#8e8e8e]">
                  PDF, TXT, or MD · Up to 4 MB
                </p>
              </div>
              <input
                type="file"
                accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                onChange={handleFileSelect}
                disabled={uploading}
                className="hidden"
              />
            </label>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="flex h-full flex-col gap-2"
            >
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title"
                maxLength={120}
                required
                className="w-full rounded-xl border border-white/10 bg-[#171717] px-3.5 py-2 text-sm text-white placeholder-[#8e8e8e] focus:border-white/25 focus:outline-hidden"
              />
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Paste notes here..."
                required
                className="w-full flex-1 resize-none rounded-xl border border-white/10 bg-[#171717] px-3.5 py-2 text-sm leading-5 text-white placeholder-[#8e8e8e] focus:border-white/25 focus:outline-hidden"
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] tabular-nums text-[#8e8e8e]">
                  {content.length.toLocaleString()} of{" "}
                  {MAX_DOCUMENT_CHARS.toLocaleString()} characters
                </span>
                <button
                  type="submit"
                  disabled={
                    saving || !title.trim() || content.trim().length < 20
                  }
                  className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#0d0d0d] transition hover:bg-[#e5e5e5] disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save note"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Saved sources (stable height prevents open/load jump) */}
        <div className="mt-4 h-36 overflow-hidden border-t border-white/8 pt-3">
          {loading ? (
            <div className="space-y-1.5">
              <div className="h-10 animate-pulse rounded-lg bg-white/6" />
              <div className="h-10 animate-pulse rounded-lg bg-white/5" />
            </div>
          ) : docs.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <p className="text-xs text-[#8e8e8e]">No sources added yet.</p>
            </div>
          ) : (
            <ul className="scrollbar-thin flex h-full flex-col gap-1 overflow-y-auto pr-1">
              {docs.map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 transition hover:bg-white/6"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm text-[#ececec]">
                      {doc.title}
                    </p>
                    <p className="text-[11px] text-[#8e8e8e]">
                      {doc.chunkCount} chunks
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(doc)}
                    aria-label="Remove source"
                    className="flex size-7 shrink-0 items-center justify-center rounded-lg text-[#9b9b9b] transition hover:bg-red-500/15 hover:text-red-300"
                  >
                    <TrashIcon />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Fixed-height footer keeps modal stable when adding/removing sources or showing errors */}
        <div className="mt-3 flex h-7 items-center justify-between gap-2">
          <p className="truncate text-xs text-red-300">{error ?? ""}</p>
          {docs.length > 0 && (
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
        title="Delete source?"
        description={
          <>
            Remove{" "}
            <span className="font-medium text-white">
              &ldquo;{pendingDelete?.title}&rdquo;
            </span>{" "}
            from Knowledge? This action cannot be undone.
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
        title="Clear all sources?"
        description="This will permanently delete all uploaded PDFs and notes from your Knowledge base."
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
