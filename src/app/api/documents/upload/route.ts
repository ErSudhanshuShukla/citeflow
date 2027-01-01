import { NextRequest, NextResponse } from "next/server";
import { extractText } from "unpdf";
import {
  MAX_UPLOAD_BYTES,
  MIN_DOCUMENT_CHARS,
  getAllowedUploadKind,
  isPdfMagicBytes,
  sanitizeDocTitle,
  truncateDocumentContent,
} from "@/lib/security/documentUpload";
import { createKnowledgeDocument } from "@/lib/ai/knowledge";
import { BadRequestError, handleApiError } from "@/lib/core/errors";
import { connectDB } from "@/lib/core/mongodb";
import { assertRateLimit, getQuotaKey, isAdminEmail } from "@/lib/security/rateLimit";
import { assertDocCapacity, requireUser } from "@/lib/security/routeAuth";

// POST /api/documents/upload — Extract text from a PDF/TXT/MD file and store chunks for RAG
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    if (!isAdminEmail(user.email)) {
      await assertRateLimit(getQuotaKey(user.email, user.id));
    }

    const formData = await req.formData().catch(() => null);
    const file = formData?.get("file");

    if (!(file instanceof File)) {
      throw new BadRequestError("Please attach a PDF, TXT, or MD file.");
    }

    if (file.size === 0) {
      throw new BadRequestError("The selected file is empty.");
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestError("File is too large. Maximum size is 4 MB.");
    }

    const kind = getAllowedUploadKind(file.name, file.type);
    if (!kind) {
      throw new BadRequestError("Only .pdf, .txt, and .md files are supported.");
    }

    // Check doc quota before parsing PDF bytes to avoid wasted CPU/memory
    await connectDB();
    await assertDocCapacity(user.id, user.email, "upload");

    let rawText = "";
    let pageCount: number | undefined;

    if (kind === "pdf") {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!isPdfMagicBytes(bytes)) {
        throw new BadRequestError("Invalid PDF file.");
      }

      const extracted = await extractText(bytes, { mergePages: true }).catch(
        () => null
      );
      if (!extracted) {
        throw new BadRequestError(
          "Could not read this PDF. It may be corrupted or password-protected."
        );
      }

      rawText = extracted.text;
      pageCount = extracted.totalPages;
    } else {
      rawText = await file.text();
    }

    const { content, truncated } = truncateDocumentContent(rawText);
    if (content.length < MIN_DOCUMENT_CHARS) {
      throw new BadRequestError(
        kind === "pdf"
          ? "Could not extract enough text from this PDF. It may be scanned or image-only."
          : "File must contain at least 20 characters of text."
      );
    }

    const titleField = formData?.get("title");
    const title =
      typeof titleField === "string" && titleField.trim()
        ? titleField.trim().slice(0, 120)
        : sanitizeDocTitle(file.name);

    const document = await createKnowledgeDocument({
      userId: user.id,
      email: user.email,
      title,
      content,
      action: "upload",
    });

    return NextResponse.json(
      {
        document,
        truncated,
        ...(pageCount !== undefined ? { pageCount } : {}),
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, { route: "POST /api/documents/upload" });
  }
}
