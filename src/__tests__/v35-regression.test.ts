import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PALETTE, PALETTE_RGB } from "../lib/palette.ts";
import { nativePairLabel } from "../lib/symbol-label.ts";
import { CHART_COLORS, mergeChartColors, type ChartColorOverrides } from "../pages/trading/constants.ts";

const here = dirname(fileURLToPath(import.meta.url));
const readSource = (rel: string) => readFileSync(join(here, rel), "utf8");

describe("v35 palette unification", () => {
  it("chart colours come from the canonical palette in both themes", () => {
    for (const theme of [CHART_COLORS.dark, CHART_COLORS.light]) {
      expect(theme.up).toBe(PALETTE.buy);
      expect(theme.down).toBe(PALETTE.sell);
      expect(theme.bidLine).toBe(PALETTE.buy);
      expect(theme.askLine).toBe(PALETTE.sell);
      expect(theme.positionLong).toBe(PALETTE.buy);
      expect(theme.positionShort).toBe(PALETTE.sell);
      expect(theme.tpLine).toBe(PALETTE.buy);
      expect(theme.slLine).toBe(PALETTE.sell);
      expect(theme.orderLine).toBe(PALETTE.order);
    }
    expect(CHART_COLORS.dark.volumeUp).toBe(`rgba(${PALETTE_RGB.buy}, 0.18)`);
    expect(CHART_COLORS.light.volumeDown).toBe(`rgba(${PALETTE_RGB.sell}, 0.25)`);
  });

  it("user colour overrides still merge over the palette defaults", () => {
    const overrides = {
      colorBackground: "", colorGrid: "", colorScaleText: "", colorCrosshair: "",
      colorBidLine: "", colorAskLine: "", colorPositionLong: "", colorPositionShort: "",
      colorOrderLine: "", colorTpLine: "", colorSlLine: "",
      candleUpColor: "#123456", candleDownColor: "",
    } satisfies ChartColorOverrides;
    const merged = mergeChartColors(CHART_COLORS.dark, overrides);
    expect(merged.up).toBe("#123456");
    expect(merged.down).toBe(PALETTE.sell);
    expect(merged.background).toBe(CHART_COLORS.dark.background);
  });

  it("design tokens carry the same accent and market colours as the code palette", () => {
    const tokens = readSource("../styles/tokens.css");
    expect(tokens).toContain(`--tnp-accent: ${PALETTE.accent}`);
    expect(tokens).toContain(`--tnp-buy: ${PALETTE.buy}`);
    expect(tokens).toContain(`--tnp-sell: ${PALETTE.sell}`);
    // The old shell blue must not survive anywhere in the shell stylesheet.
    const shell = readSource("../styles/app.css");
    expect(shell).not.toContain("#124fa6");
    expect(shell).not.toContain("#075dc6");
    expect(shell).not.toContain("#85b9ff");
    expect(shell).toContain("--n-accent: var(--tnp-accent)");
  });

  it("terminal muted text was lifted to the v35 contrast steps", () => {
    const global = readSource("../styles/global.css");
    expect(global).toContain("--muted-foreground: 215 14% 63%");
    expect(global).toContain("--muted-foreground: 215 20% 38%");
    expect(global).not.toContain("--muted-foreground: 215 12% 48%");
    expect(global).not.toContain("--muted-foreground: 215 16% 47%");
  });
});

describe("v35 code-splitting structure", () => {
  it("the shell does not statically import any top-level view", () => {
    const shell = readSource("../TradingNinjaPro.tsx");
    for (const mod of ["NinjaDashboard", "NinjaPlanner", "NinjaRiskCalculator", "NinjaMarketChart", "terminal/Terminal"]) {
      expect(shell).not.toMatch(new RegExp(`^import .*${mod}`, "m"));
    }
    expect(shell).toContain('lazy(() => import("./NinjaNativeTerminal.tsx")');
    expect(shell).toContain('lazy(() => import("./NinjaDashboard.tsx")');
    // The terminal is keep-alive after its first visit, not remounted per switch.
    expect(shell).toContain("cryptoVisited");
  });

  it("the dashboard does not statically import the backtest suite", () => {
    const dashboard = readSource("../NinjaDashboard.tsx");
    expect(dashboard).not.toMatch(/^import .*NinjaBacktest\.tsx/m);
    expect(dashboard).not.toMatch(/^import .*NinjaPerformance\.tsx/m);
    // v44: the panels load through LazyPanel import factories (so a failed
    // chunk can be re-imported on retry); the laziness this guard exists
    // for is unchanged — dynamic import, never a static one.
    expect(dashboard).toContain('import("./NinjaBacktest.tsx")');
    expect(dashboard).toContain('import("./NinjaPerformance.tsx")');
  });

  it("pair labels moved with the terminal chunk still alias USD to /USDT", () => {
    expect(nativePairLabel("BTCUSD")).toBe("BTC/USDT");
    expect(nativePairLabel("ADAUSD")).toBe("ADA/USDT");
    expect(nativePairLabel("EURUSD")).toBe("EURUSD");
  });
});
