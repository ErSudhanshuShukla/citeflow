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
