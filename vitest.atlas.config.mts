import path from "path";
import { defineConfig } from "vitest/config";

// Dedicated config for live Atlas Hybrid RAG evals — intentionally excluded from `npm test` and CI.
export default defineConfig({
  test: {
    environment: "node",
    include: ["scripts/eval-atlas.test.ts"],
    testTimeout: 180_000,
    hookTimeout: 120_000,
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
