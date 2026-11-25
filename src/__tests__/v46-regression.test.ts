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
