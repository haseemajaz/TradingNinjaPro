import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(here, "..");
const readProject = (rel: string) => readFileSync(join(here, "..", "..", rel), "utf8");
const readSrc = (rel: string) => readFileSync(join(srcRoot, rel), "utf8");

function walkTsx(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkTsx(full));
    else if (name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

describe("v38 chart core", () => {
  it("runs on Lightweight Charts 5 with the plugin-based markers/watermark APIs", () => {
    const pkg = JSON.parse(readProject("package.json")) as { dependencies: Record<string, string> };
    expect(pkg.dependencies["lightweight-charts"]).toMatch(/^\^?5\./);
    const panel = readSrc("pages/trading/ChartPanel.tsx");
    expect(panel).toContain("addSeries(CandlestickSeries");
    expect(panel).toContain("createSeriesMarkers");
    expect(panel).toContain("createTextWatermark");
    expect(panel).not.toContain("series.setMarkers(");
    expect(panel).not.toContain("addCandlestickSeries");
    expect(readSrc("pages/trading/useIndicators.ts")).not.toContain("addLineSeries");
  });

  it("the chart is created once per symbol/precision — theme is not a creation dep", () => {
    const panel = readSrc("pages/trading/ChartPanel.tsx");
    const marker = "// Re-create on symbol / precision change only";
    const at = panel.indexOf(marker);
    expect(at).toBeGreaterThan(0);
    const depsBlock = panel.slice(Math.max(0, at - 400), at);
    expect(depsBlock).toContain("pipDigits");
    expect(depsBlock).toContain("selectedSymbol");
    expect(depsBlock).not.toContain("isDark");
    expect(depsBlock).not.toContain("colors.");
    // Theme colours arrive through an applyOptions effect instead.
    expect(panel).toContain("chartRef.current?.applyOptions({");
  });

  it("ChartPanel is decomposed into focused sibling modules", () => {
    for (const mod of ["chart-history.ts", "chart-realtime.ts", "chart-overlays.ts", "chart-plugins-build.ts", "chart-panel-types.ts", "ChartPanelHud.tsx"]) {
      expect(existsSync(join(srcRoot, "pages/trading", mod)), mod).toBe(true);
    }
    const lines = readSrc("pages/trading/ChartPanel.tsx").split("\n").length;
    expect(lines).toBeLessThan(1400);
  });
});

describe("v38 visual bundle", () => {
  it("shell breakpoints use only the consolidated scale", () => {
    const css = readSrc("styles/app.css");
    const widths = new Set([...css.matchAll(/@media \((?:max|min)-width: (\d+)px\)/g)].map((m) => Number(m[1])));
    expect([...widths].sort((a, b) => a - b)).toEqual([360, 480, 481, 640, 900, 1100]);
  });

  it("the terminal stylesheet honours reduced motion and visible focus", () => {
    const css = readSrc("styles/global.css");
    expect(css).toContain("prefers-reduced-motion");
    expect(css).toContain(":focus-visible");
  });

  it("no text below the 11px floor remains in components", () => {
    const offenders: string[] = [];
    for (const file of walkTsx(srcRoot)) {
      const text = readFileSync(file, "utf8");
      if (text.includes("text-[9px]") || text.includes("text-[10px]")) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  it("the order amber comes from the palette, not re-typed literals", () => {
    expect(readSrc("lib/indicators.ts")).toContain("color: PALETTE.order");
    expect(readSrc("lib/chart-plugins/drawing-tools/renderers.ts")).toContain("PALETTE.order");
    expect(readSrc("lib/chart-plugins/drawing-tools/manager.ts")).toContain("PALETTE.order");
  });
});
