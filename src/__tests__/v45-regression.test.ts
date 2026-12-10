import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const read = (...parts: string[]) => readFileSync(join(here, ...parts), "utf8");

describe("v45 durable home + docs (bundles A)", () => {
  it("the session requests persistent storage once it owns the account (F1)", () => {
    const session = read("..", "ninja-session.ts");
    expect(session).toContain("navigator.storage?.persist?.()");
    expect(session).toContain("storageInfo");
    expect(session).toContain("storage.persisted");
    expect(session).toContain("storage.estimate");
  });

  it("the dashboard surfaces the persistence state in the account panel (F1)", () => {
    const dashboard = read("..", "NinjaDashboard.tsx");
    expect(dashboard).toContain("StoragePersistence");
    expect(dashboard).toContain("session.storageInfo()");
    expect(dashboard).toContain("<StoragePersistence session={session} />");
  });

  // F6 guards the shipped package docs, which live at the package root
  // (three levels up). A bare repo checkout — CI since the 2026-12-10
  // publish — has no package root, so the guard applies only when the
  // package layout is present.
  const inPackage = existsSync(join(here, "..", "..", "..", "START-HERE.md"));
  it.skipIf(!inPackage)("the package docs describe the current storage model and checks (F6)", () => {
    const startHere = read("..", "..", "..", "START-HERE.md");
    expect(startHere).toContain("IndexedDB");
    expect(startHere).toContain("test:e2e:prod");
    const review = read("..", "..", "..", "TECHNICAL-REVIEW.md");
    expect(review).toContain("IndexedDB");
  });
});

describe("v45 precache diet (bundle C)", () => {
  it("the precache manifest scopes lazy views to the dashboard (F3)", () => {
    const config = read("..", "..", "vite.config.ts");
    expect(config).toContain("/NinjaDashboard/.test(dyn)");
  });

  it("check:size reports the precache total (F3)", () => {
    const script = read("..", "..", "scripts", "check-bundle-size.mjs");
    expect(script).toContain("precache.json");
    expect(script).toContain("Service-worker precache");
  });
});

describe("v45 read-only mirror (bundle D)", () => {
  it("the session exposes a lock-free peek that reconciles like boot (F8)", () => {
    const session = read("..", "ninja-session.ts");
    expect(session).toContain("peekAccount");
    expect(session).toContain('choice.kind !== "record"');
  });

  it("the shell offers the mirror only in the busy state (F8)", () => {
    const shell = read("..", "TradingNinjaPro.tsx");
    expect(shell).toContain('state.status === "busy" &&');
    expect(shell).toContain("ReadOnlyMirror");
    const dashboard = read("..", "NinjaDashboard.tsx");
    expect(dashboard).toContain("Read-only copy");
    expect(dashboard).toContain("session.peekAccount()");
  });
});
