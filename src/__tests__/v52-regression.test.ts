import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const read = (...parts: string[]) => readFileSync(join(here, ...parts), "utf8");

function tsxFilesIn(...parts: string[]): string[] {
  const dir = join(here, ...parts);
  return readdirSync(dir)
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => join(dir, name));
}

describe("v52 bundle B: the last raw UI colour literals stay gone", () => {
  it("no arbitrary hex utilities remain in component files", () => {
    const files = [
      ...tsxFilesIn(".."),
      ...tsxFilesIn("..", "pages", "trading"),
      ...tsxFilesIn("..", "components"),
      ...tsxFilesIn("..", "components", "trading-dialogs"),
    ];
    const offenders = files.filter((f) => /-\[#[0-9a-fA-F]{3,8}\]/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("the TradingView toggle colour is a token, defined in both themes", () => {
    const tokens = read("..", "styles", "tokens.css");
    expect(tokens.match(/--tnp-tv: #2962ff;/g)).toHaveLength(2);
    expect(read("..", "styles", "global.css")).toContain("--color-tnp-tv: var(--tnp-tv);");
    expect(read("..", "pages", "trading", "BottomPanel.tsx")).toContain("bg-tnp-tv");
  });

  it("ChartPanel takes its label chip colour from PALETTE, not a literal", () => {
    const chartPanel = read("..", "pages", "trading", "ChartPanel.tsx");
    expect(chartPanel).not.toContain("#363a45");
    expect(chartPanel.match(/labelBackgroundColor: PALETTE\.chip/g)).toHaveLength(2);
  });

  it("the dead .tab-* classes are gone", () => {
    const css = read("..", "styles", "global.css");
    expect(css).not.toMatch(/\.tab-(active|inactive)\s*\{/);
  });
});
