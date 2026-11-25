import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

// v44: emit dist/precache.json — the chunk list the service worker precaches
// at install time (see public/sw.js). The list is the entry chunk's static
// graph plus the first level of lazy view chunks with their own static deps.
// The per-symbol demo data bundles stay runtime-cached: they hang off the
// same entry chunk as dynamic imports, so the graph cannot separate them
// from the view chunks — they are excluded by their generated
// SYMBOL_TIMEFRAME naming convention instead. Numerous, sizeable, and only
// needed once a symbol is opened.
// v45 (F3): the precache is scoped to the shell + dashboard path — the
// dashboard is the landing view, so it is the one lazy chunk precached.
// The other views (terminal, planner, research…) runtime-cache on first
// open like the data bundles: a first visit no longer downloads ~470 KB
// of terminal and chart code for users who never open it, and an offline
// first open of those views degrades to the shell's designed messaging.
// check:size reports the precache total so the number stays visible.
// The production smoke suite (e2e-prod) guards the outcome end to end.
// NOTE (v46 F5): when this scoping changes, bump CACHE_VERSION in
// public/sw.js in the same commit — browsers only reinstall the worker
// when that file changes, so a scope change here alone ships silently.
function precacheManifest(): Plugin {
  return {
    name: "tnp-precache-manifest",
    generateBundle(_options, bundle) {
      const chunks = new Map(
        Object.entries(bundle).filter((entry): entry is [string, Extract<(typeof entry)[1], { type: "chunk" }>] => entry[1].type === "chunk"),
      );
      const entryChunk = [...chunks.values()].find((chunk) => chunk.isEntry);
      if (!entryChunk) return;
      const files = new Set<string>();
      const addWithStatics = (fileName: string, depth: number): void => {
        const chunk = chunks.get(fileName);
        if (!chunk || files.has(fileName)) return;
        files.add(fileName);
        for (const css of chunk.viteMetadata?.importedCss ?? []) files.add(css);
        for (const imp of chunk.imports) addWithStatics(imp, depth);
        if (depth > 0) for (const dyn of chunk.dynamicImports) {
          // v45: only the dashboard view is precached (see header comment).
          if (/NinjaDashboard/.test(dyn)) addWithStatics(dyn, depth - 1);
        }
      };
      addWithStatics(entryChunk.fileName, 1);
      const list = [...files]
        .filter((f) => /\.(?:js|css)$/.test(f))
        .filter((f) => !/^assets\/[A-Z0-9]+_\d+[mhdw]-/.test(f))
        .sort();
      this.emitFile({ type: "asset", fileName: "precache.json", source: JSON.stringify(list) });
    },
  };
}

export default defineConfig({
  // GitHub Pages serves a project site from /<repo>/, so the demo workflow sets
  // BASE_PATH. Local builds and self-hosting stay at the domain root.
  base: process.env.BASE_PATH ?? "/",
  plugins: [react(), precacheManifest()],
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
