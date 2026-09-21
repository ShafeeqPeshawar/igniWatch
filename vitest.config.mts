import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Every test file until Phase 6C imported only relative sibling paths, so
// this alias was never exercised — not an oversight fixed reactively, but
// a genuine gap the first test to need it (use-stopwatch-display-mode.test.ts,
// via its hook's existing `@/lib/storage/local-storage` import, the same
// import path every other persisted-preference hook already uses) revealed.
// Mirrors tsconfig.json's own "@/*" -> "./src/*" mapping exactly.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
