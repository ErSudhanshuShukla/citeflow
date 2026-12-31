import { z } from "zod";
import { AppError } from "@/lib/errors";

const envSchema = z.object({
  FREEAI_API_KEY: z.string().min(1, "FREEAI_API_KEY is required"),
  FREEAI_BASE_URL: z
    .string()
    .url()
    .default("https://www.freeai.com/api/v1"),
  FREEAI_MODEL: z.string().min(1).default("auto/chat:free"),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  GEMINI_API_KEY: z.string().min(1, "GEMINI_API_KEY is required"),
  GEMINI_EMBEDDING_MODEL: z.string().min(1).default("gemini-embedding-001"),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
});

type ServerEnv = z.infer<typeof envSchema>;

let cachedEnv: ServerEnv | null = null;

// Lazily validates required server env vars on first runtime use
// (keeps `next build` working even before production secrets are injected).
export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = envSchema.safeParse({
    FREEAI_API_KEY: process.env.FREEAI_API_KEY,
    FREEAI_BASE_URL: process.env.FREEAI_BASE_URL || undefined,
    FREEAI_MODEL: process.env.FREEAI_MODEL || undefined,
    MONGODB_URI: process.env.MONGODB_URI,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_EMBEDDING_MODEL: process.env.GEMINI_EMBEDDING_MODEL || undefined,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL || undefined,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN || undefined,
  });

  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join(", ");
    throw new AppError(`Invalid server environment: ${missing}`, 500, "ENV_ERROR");
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
