import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const read = (...parts: string[]) => readFileSync(join(here, ...parts), "utf8");

describe("v47 terminal legend fix (bundle B)", () => {
  it("the chart legend header indents past the drawing tool rail (F1)", () => {
    const hud = read("..", "pages", "trading", "ChartPanelHud.tsx");
    expect(hud).toContain("absolute top-2 left-16");
    expect(hud).not.toContain("absolute top-2 left-3");
    // The rail still owns its corner — the fix moves the legend, not it.
    const rail = read("..", "pages", "trading", "DrawingToolRail.tsx");
    expect(rail).toContain("absolute left-1 top-1 z-20");
  });
});
