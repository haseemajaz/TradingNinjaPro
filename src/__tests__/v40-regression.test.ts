import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { decodeColumnar, encodeColumnar } from "../services/demo/data-codec.ts";

const here = dirname(fileURLToPath(import.meta.url));
const readSrc = (rel: string) => readFileSync(join(here, "..", rel), "utf8");
const readProject = (rel: string) => readFileSync(join(here, "..", "..", rel), "utf8");

describe("v40 slim data", () => {
  it("the columnar codec round-trips and rejects malformed payloads", () => {
    const candles = [
      { time: 1700000000, open: 10, high: 12, low: 9, close: 11, volume: 5 },
      { time: 1700003600, open: 11, high: 13, low: 10, close: 12, volume: 6 },
    ];
    expect(decodeColumnar(encodeColumnar(candles))).toEqual(candles);
    expect(decodeColumnar(null)).toBeNull();
    expect(decodeColumnar([{ time: 1 }])).toBeNull();
    expect(decodeColumnar({ t: [1], o: [1, 2], h: [1], l: [1], c: [1], v: [1] })).toBeNull();
    expect(decodeColumnar({ t: ["x"], o: [1], h: [1], l: [1], c: [1], v: [1] })).toBeNull();
  });

  it("a shipped bundle decodes to its known first candle", () => {
    const raw = JSON.parse(readProject("src/services/demo/data/BTCUSD_1d.json")) as unknown;
    const bars = decodeColumnar(raw);
    expect(bars).not.toBeNull();
    expect(bars![0]).toEqual({ time: 1694995200, open: 26527.5, high: 27409, low: 26377.35, close: 26762.51, volume: 43000.43256 });
    expect(encodeColumnar(bars!)).toEqual(raw);
  });

  it("the loader decodes before validating", () => {
    const candles = readSrc("services/demo/candles.ts");
    expect(candles).toContain("decodeColumnar(mod.default)");
    expect(candles).toContain("isValidBundledSeries(decoded, timeframe)");
  });
});

describe("v40 resilience", () => {
  it("shell views render inside an error boundary with a recovery fallback", () => {
    const shell = readSrc("TradingNinjaPro.tsx");
    expect(shell).toContain("<ShellErrorBoundary key={view}");
    expect(shell).toContain("This view hit a problem");
    expect(shell).toContain("has not been changed");
  });

  it("interaction-only terminal UI is lazy-loaded", () => {
    const panel = readSrc("pages/trading/ChartPanel.tsx");
    expect(panel).toContain('lazy(() => import("./ChartSettingsDialog.tsx")');
    expect(panel).toContain('lazy(() => import("./DrawingToolsOverlay.tsx")');
    expect(panel).not.toContain('import { ChartSettingsDialog } from');
    const hud = readSrc("pages/trading/ChartPanelHud.tsx");
    expect(hud).toContain('lazy(() => import("./DrawingToolsOverlay.tsx")');
    expect(hud).not.toContain('import { DrawingFloatingToolbar, DrawingSettingsDialog } from');
  });

  it("storage usage counts the terminal-local stores too", () => {
    expect(readSrc("ninja-session.ts")).toContain("otherBytes");
    expect(readSrc("lib/safe-storage.ts")).toContain("keys(): string[]");
    expect(readSrc("NinjaDashboard.tsx")).toContain("Drawings & chart templates on this device");
  });
});
