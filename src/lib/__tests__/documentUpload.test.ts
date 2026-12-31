import { describe, expect, it } from "vitest";
import {
  getAllowedUploadKind,
  isPdfMagicBytes,
  sanitizeDocTitle,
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
});
