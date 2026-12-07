import React from "react";
import ReactDOM from "react-dom/client";
import { safeSession } from "./lib/safe-storage.ts";
import { Root } from "./Root.tsx";
/* Font subsets (v52): latin + latin-ext only. The per-weight files
 * declare every unicode subset (Cyrillic, Greek, Vietnamese, …) — 46
 * @font-face rules, ~43 KB of CSS — for an English-language UI. */
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-ext-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-ext-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-ext-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-ext-700.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-ext-400.css";
import "@fontsource/jetbrains-mono/latin-600.css";
import "@fontsource/jetbrains-mono/latin-ext-600.css";
import "@fontsource/jetbrains-mono/latin-700.css";
import "@fontsource/jetbrains-mono/latin-ext-700.css";
import "./styles/tokens.css";
import "./styles/global.css";
import "./styles/app.css";

/** Entry point for the hosted demo. The app itself lives in Root.tsx. */

// ── Stale-deploy recovery ─────────────────────────────────────────
// After a deploy, a tab still running the old build requests lazy chunks whose
// hashes no longer exist. Reload once to pick up the new build; the session
// key stops a reload loop if the failure is something else.

const RELOAD_KEY = "vite_chunk_reload_attempted";
const RELOAD_EXPIRY_MS = 10_000;

function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes("Failed to fetch dynamically imported module") ||
    message.includes("Importing a module script failed") ||
    message.includes("ChunkLoadError") ||
    /Failed to fetch.*\.(js|css)/.test(message)
  );
}

function handleChunkLoadError(event: ErrorEvent | PromiseRejectionEvent) {
  const error = "error" in event ? event.error : event.reason;
  if (!isChunkLoadError(error)) return;

  const lastReload = safeSession.getItem(RELOAD_KEY);
  if (lastReload && Date.now() - Number(lastReload) < RELOAD_EXPIRY_MS) {
    console.warn("[ChunkLoader] Reload loop detected, skipping auto-reload:", error);
    return;
  }

  console.warn("[ChunkLoader] Chunk load failed, reloading page:", error);
  safeSession.setItem(RELOAD_KEY, String(Date.now()));
  window.location.reload();
}

window.addEventListener("error", handleChunkLoadError);
window.addEventListener("unhandledrejection", handleChunkLoadError);

// ── Service worker (v37) ──────────────────────────────────────────
// Production only: the dev server must always serve fresh modules. The
// worker itself is network-first for navigations (see public/sw.js), so
// registering it can never pin a tab to a stale deploy.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("./sw.js").catch(() => {
      // Offline support is an enhancement; the app runs normally without it.
    });
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
