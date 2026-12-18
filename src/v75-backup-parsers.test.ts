import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  exportChartPreferencesBackup,
  parseChartPreferencesBackup,
  restoreChartPreferences,
} from "./ninja-chart-preferences-backup.ts";
import {
  exportDrawingBackup,
  parseDrawingBackup,
  restoreDrawings,
} from "./ninja-drawing-backup.ts";
import {
  exportTemplateBackup,
  parseTemplateBackup,
  restoreTemplates,
} from "./ninja-template-backup.ts";
import type { Mode } from "./ninja-session.ts";

const storage = window.localStorage;
const NOW = "2026-12-18T00:00:00.000Z";

const grantingLocks = (onName?: (name: string) => void) =>
  ({
    request: async (name: string, _opts: unknown, cb: (lock: unknown) => unknown) => {
      onName?.(name);
      return cb({});
    },
  }) as unknown as LockManager;

const chartPrefsBackup = (preferences: Record<string, string> = { showGrid: "true" }) =>
  JSON.stringify({ format: "TradingNinjaPro.chart-preferences.v1", savedAt: NOW, preferences });

const drawingBackup = () =>
  JSON.stringify({
    format: "TradingNinjaPro.drawings.v1",
    symbol: "BTCUSD",
    savedAt: NOW,
    drawings: [{ id: "d1", type: "trendline", price: 100, color: "#2962ff" }],
  });

const templateBackup = () =>
  JSON.stringify({
    format: "TradingNinjaPro.chart-templates.v1",
    savedAt: NOW,
    templates: [
      {
        id: "t1",
        name: "Default",
        layoutType: "standard",
        isDefault: true,
        panels: [{ version: 1, prefs: {}, indicators: [], plugins: [] }],
        updatedAt: NOW,
      },
    ],
  });

beforeEach(() => {
  storage.removeItem("trader_prefs");
  storage.removeItem("trader_prefs:local-user");
  storage.removeItem("oc_drawings_BTCUSD");
  storage.removeItem("oc_chart_templates");
});

afterEach(() => {
  storage.removeItem("trader_prefs");
  storage.removeItem("trader_prefs:local-user");
  storage.removeItem("oc_drawings_BTCUSD");
  storage.removeItem("oc_chart_templates");
});

describe("chart preferences backup", () => {
  it("exports an empty snapshot from empty storage", () => {
    const text = exportChartPreferencesBackup(storage);
    expect(JSON.parse(text).preferences).toEqual({});
    expect(parseChartPreferencesBackup(text).format).toBe(
      "TradingNinjaPro.chart-preferences.v1",
    );
  });

  it("refuses stored preferences that are oversized or unreadable", () => {
    storage.setItem("trader_prefs", "x".repeat(100_001));
    expect(() => exportChartPreferencesBackup(storage)).toThrow(
      "Stored preferences exceed 100 KB.",
    );
    storage.setItem("trader_prefs", "123");
    expect(() => exportChartPreferencesBackup(storage)).toThrow(
      "Stored preferences could not be read safely.",
    );
  });

  it("refuses to restore while native chart template autosave is on", async () => {
    storage.setItem("trader_prefs", JSON.stringify({ chartTemplateAutosave: "true" }));
    await expect(
      restoreChartPreferences(storage, grantingLocks(), "demo", chartPrefsBackup(), () => true),
    ).rejects.toThrow("Disable native chart template autosave before restoring chart preferences.");
  });

  it("restores preferences and disables autosave in the stored snapshot", async () => {
    await restoreChartPreferences(storage, grantingLocks(), "demo", chartPrefsBackup(), () => true);
    const stored = JSON.parse(storage.getItem("trader_prefs:local-user")!);
    expect(stored.showGrid).toBe("true");
    expect(stored.chartTemplateAutosave).toBe("false");
  });
});

describe("drawing backup", () => {
  it("exports an empty list from empty storage and refuses oversized stored drawings", () => {
    const text = exportDrawingBackup(storage, "BTCUSD");
    expect(JSON.parse(text).drawings).toEqual([]);
    expect(parseDrawingBackup(text, "BTCUSD").drawings).toEqual([]);
    storage.setItem("oc_drawings_BTCUSD", "x".repeat(1_000_001));
    expect(() => exportDrawingBackup(storage, "BTCUSD")).toThrow(
      "Stored drawings exceed the 1 MB limit; nothing was changed.",
    );
  });

  it("locks the other data mode when restoring in live mode", async () => {
    const names: string[] = [];
    await restoreDrawings(storage, grantingLocks((n) => names.push(n)), "live" as Mode, drawingBackup(), "BTCUSD", () => true);
    expect(names).toEqual(["TradingNinjaPro:demo"]);
    expect(JSON.parse(storage.getItem("oc_drawings_BTCUSD")!)).toHaveLength(1);
  });

  it("refuses when the session stops being ready inside the lock", async () => {
    let calls = 0;
    const isReady = () => {
      calls += 1;
      return calls === 1;
    };
    await expect(
      restoreDrawings(storage, grantingLocks(), "demo" as Mode, drawingBackup(), "BTCUSD", isReady),
    ).rejects.toThrow("The account session is no longer ready; drawings were not changed.");
    expect(storage.getItem("oc_drawings_BTCUSD")).toBeNull();
  });
});

describe("template backup", () => {
  it("refuses an oversized backup input", () => {
    expect(() => parseTemplateBackup("x".repeat(1_000_001))).toThrow(
      "Template backup exceeds 1 MB.",
    );
  });

  it("exports an empty list from empty storage and refuses oversized stored templates", () => {
    const text = exportTemplateBackup(storage);
    expect(JSON.parse(text).templates).toEqual([]);
    expect(parseTemplateBackup(text).templates).toEqual([]);
    storage.setItem("oc_chart_templates", "x".repeat(1_000_001));
    expect(() => exportTemplateBackup(storage)).toThrow("Stored templates exceed 1 MB.");
  });

  it("refuses to restore while native chart template autosave is on", async () => {
    storage.setItem("trader_prefs", JSON.stringify({ chartTemplateAutosave: "true" }));
    await expect(
      restoreTemplates(storage, grantingLocks(), "demo" as Mode, templateBackup(), () => true),
    ).rejects.toThrow("Disable native chart template autosave before restoring templates.");
  });

  it("restores templates once autosave is off", async () => {
    await restoreTemplates(storage, grantingLocks(), "demo" as Mode, templateBackup(), () => true);
    expect(JSON.parse(storage.getItem("oc_chart_templates")!)).toHaveLength(1);
  });
});
