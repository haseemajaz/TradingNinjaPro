import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const read = (...parts: string[]) => readFileSync(join(here, ...parts), "utf8");

describe("v46 recovery containment (bundle A)", () => {
  it("the shell wraps every recovery-screen lazy in a RecoveryBoundary (F1)", () => {
    const shell = read("..", "TradingNinjaPro.tsx");
    // Two BackupControls usages (recovery screen + error fallback) and
    // the busy state's mirror — three boundaries in total.
    expect(shell.match(/<RecoveryBoundary/g)?.length).toBe(3);
    expect(shell).toContain('label="The read-only copy"');
    const boundary = read("..", "components", "RecoveryBoundary.tsx");
    expect(boundary).toContain("could not be loaded");
  });
});

describe("v46 refresh + honest numbers (bundles B + C)", () => {
  it("the heavy component tests carry explicit 30s timeouts (F7)", () => {
    for (const file of ["ninja-backtest-sensitivity.test.tsx", "ninja-backtest-split.test.tsx", "ninja-scanner-lifecycle.test.tsx"]) {
      expect(read("..", file)).toContain("{ timeout: 30_000 }");
    }
  });

  it("the storage gauge reports the record, not the mirror (F4)", () => {
    const session = read("..", "ninja-session.ts");
    expect(session).toContain("bytes: storedBytes");
    expect(session).toContain("storedBytes = text.length");
    expect(session).toContain("storedBytes = choice.text.length");
  });

  it("the SW cache version moved with the precache discipline note (F5)", () => {
    expect(read("..", "..", "public", "sw.js")).toContain('CACHE_VERSION = "tnp-shell-v3"');
    expect(read("..", "..", "vite.config.ts")).toContain("bump CACHE_VERSION");
  });

  it("the production suite carries the boot-transfer tripwire (F3)", () => {
    const spec = read("..", "..", "e2e-prod", "production.spec.ts");
    expect(spec).toContain("tripwire");
    expect(spec).toContain("1_600_000");
  });
});
