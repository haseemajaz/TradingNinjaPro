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

  it("the version is current in the package and the app strings", () => {
    // Written for the 0.3.0 cut (v43); updated at each subsequent cut —
    // v47 promoted the markers to 0.4.0, v51 to 0.5.0, v53 to 0.6.0, v56 to 0.7.0.
    const pkg = JSON.parse(readProject("package.json")) as { version: string };
    expect(pkg.version).toBe("0.7.0");
    expect(readSrc("TradingNinjaPro.tsx")).toContain(">V0.7</span>");
    expect(readSrc("NinjaDashboard.tsx")).toContain("YOUR RESEARCH DESK / V0.7");
    // The footer carried a stale v0.3 until the v53 publish prep caught
    // it in the front-page screenshot — pin it with the other markers.
    expect(readSrc("TradingNinjaPro.tsx")).toContain("Disciplined by practice. · v0.7");
  });

  it("the changelog records each cut, not pending", () => {
    const changelog = readProject("CHANGELOG.md");
    expect(changelog).toContain("# TradingNinjaPro v0.7.0");
    expect(changelog).toContain("## v0.7.0 (11 December 2026)");
    expect(changelog).toContain("## v0.6.0 (10 December 2026)");
    expect(changelog).toContain("## v0.5.0 (6 December 2026)");
    // History is not rewritten by a new cut: earlier headings stand.
    expect(changelog).toContain("## v0.4.0 (26 November 2026)");
    expect(changelog).toContain("## v0.3.0 (22 November 2026)");
    expect(changelog).not.toContain("## Pre-0.3.0 development candidates");
  });
});
