"use client";

import {
  useEffect,
  useState,
  type ChangeEvent,
  type DragEvent,
  type SubmitEvent,
} from "react";
import { ConfirmDialog } from "@/components/modals/ConfirmDialog";
import { ModalShell } from "@/components/modals/ModalShell";
import { BookIcon, PaperclipIcon, TrashIcon } from "@/components/ui/icons";
import { apiJson } from "@/lib/core/apiClient";
import {
  MAX_DOCUMENTS_PER_USER,
  MAX_DOCUMENT_CHARS,
  MAX_UPLOAD_BYTES,
  getAllowedUploadKind,
} from "@/lib/security/documentUpload";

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

      const data = await apiJson<{
        document?: DocumentSummary;
        pageCount?: number;
        truncated?: boolean;
      }>("/api/documents/upload", { method: "POST", body: formData }, "Upload failed.");
      if (!data.document) throw new Error("Upload failed.");

      setDocs((prev) => [data.document!, ...prev]);
      const pages = data.pageCount ? ` (${data.pageCount} pages)` : "";
      if (data.truncated) {
        onToast(
          `Added to Knowledge${pages} · Truncated to ${MAX_DOCUMENT_CHARS.toLocaleString()} chars`
        );
      } else {
        onToast(`Added to Knowledge${pages}`);
      }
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
      const data = await apiJson<{ document?: DocumentSummary }>(
        "/api/documents",
        { method: "POST", body: JSON.stringify({ title, content }) },
        "Failed to save note."
      );
      if (!data.document) throw new Error("Failed to save note.");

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
      await apiJson(
        `/api/documents/${pendingDelete.id}`,
        { method: "DELETE" },
        "Failed to remove document."
      );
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
      await apiJson(
        "/api/documents?all=true",
        { method: "DELETE" },
        "Failed to clear sources."
      );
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
    <ModalShell
      open={open}
      ariaLabel="Knowledge documents"
      title="Knowledge"
      subtitle={`${docs.length} / ${MAX_DOCUMENTS_PER_USER} used · Max 4 MB`}
      icon={<BookIcon className="size-4" />}
      closeLabel="Close knowledge modal"
      escapeEnabled={!pendingDelete && !clearAllOpen}
      onClose={onClose}
      dialogs={
        <>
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
            description="Delete all uploaded sources?"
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
                  {uploading ? "Processing file..." : "Upload file"}
                </p>
                <p className="mt-0.5 text-xs text-[#8e8e8e]">
                  PDF, TXT, MD · Max 4 MB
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
              <p className="text-xs text-[#8e8e8e]">No sources yet.</p>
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

        {/* Stable-height footer matching SharedLinksModal revoke button design */}
        <div className="mt-4 flex min-h-10 items-center justify-between gap-3 pb-[env(safe-area-inset-bottom)] sm:pb-0">
          <p className="min-w-0 truncate text-xs text-red-300">{error ?? ""}</p>
          {docs.length > 0 && (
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
