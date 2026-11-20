import { describe, expect, it, vi } from "vitest";
import { exportChartPreferencesBackup, parseChartPreferencesBackup, restoreChartPreferences } from "./ninja-chart-preferences-backup.ts";
const locks = (available: boolean) => ({ request: vi.fn(async (_: string, __: unknown, cb: (lock: object | null) => unknown) => cb(available ? {} : null)) }) as unknown as LockManager;
function storage(initial: Record<string, string> = {}): Storage { const m = new Map(Object.entries(initial)); return { get length() { return m.size; }, clear: () => m.clear(), getItem: (k) => m.get(k) ?? null, key: (i) => [...m.keys()][i] ?? null, removeItem: (k) => { m.delete(k); }, setItem: (k, v) => { m.set(k, v); } }; }
const file = (preferences: unknown) => JSON.stringify({ format: "TradingNinjaPro.chart-preferences.v1", savedAt: "2026-01-01T00:00:00.000Z", preferences });
describe("native chart settings backup", () => {
  it("round trips chart settings and preserves unrelated preferences", async () => {
    const s = storage({ "trader_prefs:local-user": JSON.stringify({ showGrid: "false", colorBackground: "#abc123", activePlugins: '["session"]', accentColor: "blue", chartTemplateAutosave: "false" }), other: "unchanged" });
    const text = exportChartPreferencesBackup(s); expect(parseChartPreferencesBackup(text).preferences).toEqual({ showGrid: "false", colorBackground: "#abc123", activePlugins: '["session"]' });
    s.setItem("trader_prefs:local-user", JSON.stringify({ showGrid: "true", showVolume: "false", accentColor: "red" }));
    const l = locks(true); await restoreChartPreferences(s, l, "live", text, () => true);
    expect(l.request).toHaveBeenCalledWith("TradingNinjaPro:demo", { ifAvailable: true }, expect.any(Function));
    expect(JSON.parse(s.getItem("trader_prefs:local-user")!)).toEqual({ showGrid: "false", colorBackground: "#abc123", activePlugins: '["session"]', accentColor: "red", chartTemplateAutosave: "false" }); expect(s.getItem("other")).toBe("unchanged");
  });
  it("resets absent settings without reviving legacy preferences", async () => { const s = storage({ trader_prefs: JSON.stringify({ showGrid: "false" }) }); await restoreChartPreferences(s, locks(true), "demo", file({}), () => true); expect(JSON.parse(s.getItem("trader_prefs:local-user")!)).toEqual({ chartTemplateAutosave: "false" }); });
  it("refuses malformed files, conflicts, autosave, unavailable storage and lost sessions without changing data", async () => {
    const s = storage({ "trader_prefs:local-user": '{"chartTemplateAutosave":"true","showGrid":"false"}' }); const before = s.getItem("trader_prefs:local-user");
    for (const t of ["{", " ".repeat(100_001), file({ unknown: "x" }), file({ showGrid: "yes" }), file({ activePlugins: "{}" }), file({ colorGrid: "javascript:x" })]) await expect(restoreChartPreferences(s, locks(true), "live", t, () => true)).rejects.toThrow();
    await expect(restoreChartPreferences(s, locks(false), "live", file({}), () => true)).rejects.toThrow(/other data-mode/);
    await expect(restoreChartPreferences(s, undefined, "live", file({}), () => true)).rejects.toThrow(/locked/);
    await expect(restoreChartPreferences(s, locks(true), "live", file({}), () => true)).rejects.toThrow(/Disable/);
    await expect(restoreChartPreferences(s, locks(true), "live", file({}), () => false)).rejects.toThrow(/locked/);
    expect(s.getItem("trader_prefs:local-user")).toBe(before);
    s.setItem("trader_prefs:local-user", "{}"); const fail = { ...s, setItem: () => { throw new Error("quota"); } }; await expect(restoreChartPreferences(fail, locks(true), "live", file({}), () => true)).rejects.toThrow(/quota/);
  });
  it("does not export unsupported saved values", () => { const s = storage({ trader_prefs: '{"showGrid":"bad"}' }); expect(() => exportChartPreferencesBackup(s)).toThrow(); });
});
