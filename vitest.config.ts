/// <reference types="vitest" />
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/__tests__/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
    coverage: {
      provider: "v8",
      reporter: ["text"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/__tests__/**", "src/types/**", "src/main.tsx"],
      // Ratchet floor, set just below the v37 measured baseline (30.5 / 29.6 /
      // 27.6 / 30.0 overall; engine 93.1 / 83.0 / 96.9 / 95.7). Raise these as
      // coverage grows; never lower them to make a run pass.
      thresholds: {
        statements: 29,
        branches: 28,
        functions: 26,
        lines: 29,
        "src/services/demo/engine.ts": { statements: 90, branches: 80, functions: 94, lines: 93 },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
