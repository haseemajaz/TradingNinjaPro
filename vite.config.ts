import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  // GitHub Pages serves a project site from /<repo>/, so the demo workflow sets
  // BASE_PATH. Local builds and self-hosting stay at the domain root.
  base: process.env.BASE_PATH ?? "/",
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@propsim/types": path.resolve(__dirname, "./src/vendor/types.ts"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            // v35: finer vendor splits so a cached chart engine is not
            // invalidated by an app release, and vice versa. Order matters:
            // "@tanstack/react-query" also matches the react checks below.
            if (id.includes("/lightweight-charts/") || id.includes("/fancy-canvas/")) {
              return "vendor-charts";
            }
            if (id.includes("/@tanstack/")) {
              return "vendor-query";
            }
            if (id.includes("/@radix-ui/")) {
              return "vendor-ui";
            }
            if (
              id.includes("/react/") ||
              id.includes("/react-dom/") ||
              id.includes("/react-router") ||
              id.includes("/zustand/") ||
              id.includes("/scheduler/")
            ) {
              return "vendor-react";
            }
            if (id.includes("/lucide-react/")) {
              return "vendor-icons";
            }
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://localhost:3000",
        ws: true,
      },
    },
  },
});
