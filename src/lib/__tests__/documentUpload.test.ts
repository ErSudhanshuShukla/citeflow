import { describe, expect, it } from "vitest";
import {
  MAX_DOCUMENT_CHARS,
  getAllowedUploadKind,
  isPdfMagicBytes,
  sanitizeDocTitle,
  truncateDocumentContent,
} from "@/lib/security/documentUpload";

describe("documentUpload helpers", () => {
  it("strictly allows only .pdf, .txt, and .md extensions", () => {
    expect(getAllowedUploadKind("notes.PDF", "")).toBe("pdf");
    expect(getAllowedUploadKind("guide.md", "")).toBe("text");
    expect(getAllowedUploadKind("readme.txt", "text/plain")).toBe("text");
    expect(getAllowedUploadKind("file.bin", "application/pdf")).toBeNull();
    expect(getAllowedUploadKind("script.js", "text/plain")).toBeNull();
    expect(getAllowedUploadKind("photo.png", "image/png")).toBeNull();
  });

  it("validates %PDF magic bytes", () => {
    const validPdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
    const invalidPdf = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    expect(isPdfMagicBytes(validPdf)).toBe(true);
    expect(isPdfMagicBytes(invalidPdf)).toBe(false);
    expect(isPdfMagicBytes(new Uint8Array([0x25, 0x50]))).toBe(false);
  });

  it("sanitizes uploaded filenames into readable titles", () => {
    expect(sanitizeDocTitle("my_resume-2026.pdf")).toBe("my resume 2026");
    expect(sanitizeDocTitle("System_Design.md")).toBe("System Design");
    expect(sanitizeDocTitle(".pdf")).toBe("Uploaded Document");
  });

  it("reports truncated=true only when cleaned content exceeds MAX_DOCUMENT_CHARS", () => {
    const short = truncateDocumentContent("  hello\0world  ");
    expect(short).toEqual({ content: "helloworld", truncated: false });

    const exact = truncateDocumentContent("a".repeat(MAX_DOCUMENT_CHARS));
    expect(exact.truncated).toBe(false);
    expect(exact.content).toHaveLength(MAX_DOCUMENT_CHARS);

    const over = truncateDocumentContent("a".repeat(MAX_DOCUMENT_CHARS + 50));
    expect(over.truncated).toBe(true);
    expect(over.content).toHaveLength(MAX_DOCUMENT_CHARS);
  });
});
