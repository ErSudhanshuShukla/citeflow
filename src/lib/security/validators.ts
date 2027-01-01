import { z } from "zod";
import { MAX_MEMORY_LENGTH } from "@/lib/ai/memory";
import { BadRequestError } from "@/lib/core/errors";
import { FREEAI_MODELS } from "@/types/chat";

const ALLOWED_MODEL_IDS = FREEAI_MODELS.map((m) => m.id) as [
  string,
  ...string[],
];

export const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1, "Message content cannot be empty.").max(12000),
});

export const chatRequestSchema = z.object({
  messages: z
    .array(chatMessageSchema)
    .min(1, "At least one message is required.")
    .max(500, "Conversation is too long."),
  model: z.enum(ALLOWED_MODEL_IDS).optional(),
  chatId: z.string().nullable().optional(),
  temporary: z.boolean().optional(),
  replaceFromIndex: z.number().int().min(0).max(499).optional(),
});

export const createChatSchema = z.object({
  title: z.string().trim().min(1).max(100).optional(),
  model: z.enum(ALLOWED_MODEL_IDS).optional(),
});

export const updateChatSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Chat title cannot be empty.")
      .max(100, "Chat title is too long.")
      .optional(),
    isPinned: z.boolean().optional(),
  })
  .refine(
    (data) => data.title !== undefined || data.isPinned !== undefined,
    "Provide a title or isPinned value to update."
  );

export const userPreferencesSchema = z.object({
  desktopSidebarOpen: z.boolean(),
});

export const createDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Document title is required.")
    .max(120, "Title is too long."),
  content: z
    .string()
    .trim()
    .min(20, "Add at least 20 characters of text.")
    .max(100_000, "Document is too large (max 100k characters)."),
});

export const createMemorySchema = z.object({
  content: z
    .string()
    .trim()
    .min(3, "Memory must be at least 3 characters.")
    .max(
      MAX_MEMORY_LENGTH,
      `Memory must be under ${MAX_MEMORY_LENGTH} characters.`
    ),
});

export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const message = result.error.issues[0]?.message || "Invalid request body.";
    throw new BadRequestError(message);
  }
  return result.data;
}
