export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel-safe)
export const MAX_DOCUMENT_CHARS = 100_000;
export const MIN_DOCUMENT_CHARS = 20;
export const MAX_DOCUMENTS_PER_USER = 5;

export type UploadFileKind = "pdf" | "text";

export function getAllowedUploadKind(
  fileName: string,
  _mimeType = ""
): UploadFileKind | null {
  void _mimeType;
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".txt") || lower.endsWith(".md")) return "text";
  return null;
}

export function isPdfMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 // F
  );
}

export function sanitizeDocTitle(fileName: string): string {
  const cleaned = fileName
    .replace(/\.(pdf|txt|md)$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

  return cleaned || "Uploaded Document";
}

/**
 * Strips NUL bytes, trims whitespace, and caps extracted text at `maxChars`.
 * Returns whether the text was truncated so callers can notify the user.
 */
export function truncateDocumentContent(
  rawText: string,
  maxChars = MAX_DOCUMENT_CHARS
): { content: string; truncated: boolean } {
  const cleaned = rawText.replace(/\0/g, "").trim();
  if (cleaned.length > maxChars) {
    return { content: cleaned.slice(0, maxChars), truncated: true };
  }
  return { content: cleaned, truncated: false };
}
