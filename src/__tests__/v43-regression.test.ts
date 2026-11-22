import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * v43 guards (Bundle A "Prove it" + the 0.3.0 cut):
 * - the shell connects the session adapter's market data (alerts and stream
 *   health must work without visiting the terminal first), with no
 *   disconnect cleanup that could strand the feed;
 * - the version markers moved to 0.3.0 together.
 */

const here = dirname(fileURLToPath(import.meta.url));
const readSrc = (rel: string) => readFileSync(join(here, "..", rel), "utf8");
const readProject = (rel: string) => readFileSync(join(here, "..", "..", rel), "utf8");

describe("v43 prove it + 0.3.0", () => {
  it("the shell connects the session adapter's market data on mount", () => {
    const shell = readSrc("TradingNinjaPro.tsx");
    expect(shell).toContain("adapter.marketData.connect?.()");
    // No shell-side disconnect: the terminal's wsClient owns disconnect,
    // and a cleanup here can land after its (re)connect and stop the feed.
    expect(shell).not.toContain("adapter.marketData.disconnect");
  });

  it("the version is 0.3.0 in the package and the app strings", () => {
    const pkg = JSON.parse(readProject("package.json")) as { version: string };
    expect(pkg.version).toBe("0.3.0");
    expect(readSrc("TradingNinjaPro.tsx")).toContain(">V0.3</span>");
    expect(readSrc("NinjaDashboard.tsx")).toContain("YOUR RESEARCH DESK / V0.3");
  });

  it("the changelog records 0.3.0 as cut, not pending", () => {
    const changelog = readProject("CHANGELOG.md");
    expect(changelog).toContain("# TradingNinjaPro v0.3.0");
    expect(changelog).toContain("## v0.3.0 (22 November 2026)");
    expect(changelog).not.toContain("## Pre-0.3.0 development candidates");
  });
});
