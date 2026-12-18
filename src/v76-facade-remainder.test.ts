import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDemoAdapter } from "./adapter/demo.ts";
import { setAdapter } from "./adapter/registry.ts";
import { api } from "./services/api.ts";
import {
  parseChartPreferencesBackup,
  restoreChartPreferences,
} from "./ninja-chart-preferences-backup.ts";
import { restoreTemplates } from "./ninja-template-backup.ts";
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
  setAdapter(createDemoAdapter());
  storage.removeItem("trader_prefs");
  storage.removeItem("trader_prefs:local-user");
  storage.removeItem("oc_chart_templates");
});

afterEach(() => {
  storage.removeItem("trader_prefs");
  storage.removeItem("trader_prefs:local-user");
  storage.removeItem("oc_chart_templates");
});

describe("replay defaults through the facade", () => {
  it("starts a replay at speed 1 when no speed is given", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const started = await api.replayStart("demo", today);
    expect(started.speed).toBe(1);
    expect(started.seed).toBeNull();
    await api.replayStop("demo", today);
  });
});

describe("chart preferences backup remainder", () => {
  it("accepts a valid magnetMode and rejects an unknown one", () => {
    const valid = parseChartPreferencesBackup(
      chartPrefsBackup({ magnetMode: "weak" }),
    );
    expect(valid.preferences.magnetMode).toBe("weak");
    expect(() =>
      parseChartPreferencesBackup(chartPrefsBackup({ magnetMode: "sideways" })),
    ).toThrow();
  });

  it("refuses when the session stops being ready inside the lock", async () => {
    let calls = 0;
    const isReady = () => {
      calls += 1;
      return calls === 1;
    };
    await expect(
      restoreChartPreferences(storage, grantingLocks(), "demo", chartPrefsBackup(), isReady),
    ).rejects.toThrow("The account session is no longer ready; preferences were not changed.");
  });
});

describe("template backup remainder", () => {
  it("refuses when the session stops being ready inside the lock", async () => {
    let calls = 0;
    const isReady = () => {
      calls += 1;
      return calls === 1;
    };
    await expect(
      restoreTemplates(storage, grantingLocks(), "demo" as Mode, templateBackup(), isReady),
    ).rejects.toThrow("The account session is no longer ready; templates were not changed.");
  });

  it("refuses when the stored chart preferences are unreadable", async () => {
    storage.setItem("trader_prefs", "123");
    await expect(
      restoreTemplates(storage, grantingLocks(), "demo" as Mode, templateBackup(), () => true),
    ).rejects.toThrow("Chart preferences could not be read safely; templates were not changed.");
  });
});
