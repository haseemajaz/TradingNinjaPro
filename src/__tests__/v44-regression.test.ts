import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * v44 guards. Bundle A (audit F1/F2/F6):
 * - the service worker precaches the build's entry/view chunks at install
 *   (first-visit offline used to render a blank page);
 * - the build emits the precache manifest, demo data bundles excluded;
 * - a production smoke suite exists and is wired into npm + CI;
 * - the dev e2e config carries a CI diagnostics profile.
 */

const here = dirname(fileURLToPath(import.meta.url));
const readProject = (rel: string) => readFileSync(join(here, "..", "..", rel), "utf8");

describe("v44 ship-shape shell", () => {
  it("the service worker precaches from the build manifest (F1)", () => {
    const sw = readProject("public/sw.js");
    // The invariant is a versioned cache name that activate() prunes to —
    // not the literal version, which v46 bumped to v3 (same treatment as
    // the v35 laziness guard in v44).
    expect(sw).toMatch(/const CACHE_VERSION = "tnp-shell-v\d+";/);
    expect(sw).toContain("caches.open(CACHE_VERSION)");
    expect(sw).toContain("precache.json");
    expect(sw).toContain("precacheEntryAssets");
    // The trim must never evict the precached shell (insertion order puts
    // the precache first, so an unprotected oldest-first trim would eat it).
    expect(sw).toContain("precacheUrls");
    // Servers answer Vary: Origin; install-time fetches carry different
    // Origin headers than page module requests, so asset lookups ignore it.
    expect(sw).toContain("ignoreVary: true");
  });

  it("the build emits the precache manifest without demo data bundles", () => {
    const config = readProject("vite.config.ts");
    expect(config).toContain("tnp-precache-manifest");
    expect(config).toContain("precache.json");
    expect(config).toContain("[A-Z0-9]+_\\d+[mhdw]-");
  });

  it("the production smoke suite is wired into npm and CI (F2)", () => {
    const prod = readProject("playwright.prod.config.ts");
    expect(prod).toContain("vite preview");
    expect(prod).toContain("./e2e-prod");
    const pkg = JSON.parse(readProject("package.json")) as { scripts: Record<string, string> };
    expect(pkg.scripts["test:e2e:prod"]).toContain("playwright.prod.config");
    expect(readProject(".github/workflows/ci.yml")).toContain("test:e2e:prod");
  });

  it("the dev e2e config has a CI diagnostics profile (F6)", () => {
    const config = readProject("playwright.config.ts");
    expect(config).toContain("process.env.CI ? 2 : 0");
    expect(config).toContain("on-first-retry");
  });
});

describe("v44 persistence (Bundle D)", () => {
  it("the session boots from IndexedDB with localStorage as mirror (F4)", () => {
    const session = readProject("src/ninja-session.ts");
    expect(session).toContain("chooseStoredRecord");
    expect(session).toContain("idbStorage.get(key)");
    expect(session).toContain("await begin()");
    const idb = readProject("src/lib/idb-storage.ts");
    expect(idb).toContain('typeof indexedDB === "undefined"');
    expect(idb).toContain("OPEN_TIMEOUT_MS");
  });
});

describe("v44 panel resilience", () => {
  it("the dashboard's lazy panels render through LazyPanel (F5)", () => {
    const dashboard = readProject("src/NinjaDashboard.tsx");
    expect(dashboard).toContain("load={loadPerformance}");
    expect(dashboard).toContain("load={loadBacktest}");
    const boundary = readProject("src/components/PanelBoundary.tsx");
    expect(boundary).toContain("Retry loading this panel");
    // A fresh lazy() per attempt: React.lazy caches a rejected import, so
    // retrying through the same lazy component could never succeed.
    expect(boundary).toContain("useState(() => lazy(load))");
    expect(boundary).toContain("setLoaded(() => lazy(load))");
  });
});
