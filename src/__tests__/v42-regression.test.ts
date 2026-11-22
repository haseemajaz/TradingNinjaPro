import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * v42 bundles B + C guards (audit F2/F4/F5/F6):
 * - the heavy bundle test carries an explicit timeout, not the 5s default;
 * - no icon-only button in the terminal lacks an accessible name;
 * - the service worker bounds its asset cache;
 * - the changelog's candidate sections sit under one parent heading.
 */

const here = dirname(fileURLToPath(import.meta.url));
const readSrc = (rel: string) => readFileSync(join(here, "..", rel), "utf8");
const readProject = (rel: string) => readFileSync(join(here, "..", "..", rel), "utf8");

describe("v42 steady suite + release hygiene", () => {
  it("the all-bundles validation test has an explicit timeout (F2)", () => {
    const candles = readSrc("services/demo/candles.test.ts");
    expect(candles).toContain('{ timeout: 30_000 }');
  });

  it("every icon-only button in the audited files has an accessible name (F6)", () => {
    const expectations: Array<[string, string]> = [
      ["pages/trading/ChartSettingsDialog.tsx", 'aria-label="Close chart settings"'],
      ["pages/trading/ChartTemplatesMenu.tsx", 'aria-label="Autosave drawings and templates"'],
      ["pages/trading/ChartToolbar.tsx", 'aria-label="Toggle right panel"'],
      ["pages/trading/DrawingToolsOverlay.tsx", 'aria-label="Close drawing settings"'],
      ["pages/trading/ObjectTreePanel.tsx", 'aria-label="Close object tree"'],
    ];
    for (const [file, label] of expectations) {
      expect(readSrc(file), file).toContain(label);
    }
  });

  it("the service worker trims its asset cache on activate (F5)", () => {
    const sw = readProject("public/sw.js");
    expect(sw).toContain("MAX_ASSET_ENTRIES");
    expect(sw).toContain('pathname.includes("/assets/")');
  });

  it("the changelog groups candidates under one parent with the 0.3.0 rule (F4)", () => {
    const changelog = readProject("CHANGELOG.md");
    // v43 fulfilled the rule: the candidate parent was promoted to the
    // v0.3.0 release heading. The grouping itself (one parent, no stacked
    // "Unreleased" release headings) is still guarded here and in v43's test.
    expect(changelog).toContain("## v0.3.0 (22 November 2026)");
    expect(changelog).not.toMatch(/^## Unreleased — v\d+ candidate/m);
  });
});
