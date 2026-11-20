import { z } from "zod";
import { preflightBackup, type Mode } from "./ninja-session.ts";

// Only chart settings are included, not other trader preferences or template linkage.
const booleanKeys = ["showBidLine", "showAskLine", "overlayPositionsOnChart", "drawingMagnet", "stayInDrawingMode", "showWicks", "showCandleBorders", "showVolume", "showGrid", "showWatermark", "showCountdown", "showOhlcLegend", "challengeOverlay", "challengeDailyLossLine", "challengeMaxDrawdownLine", "challengeProfitTargetLine"] as const;
const colorKeys = ["candleUpColor", "candleDownColor", "colorBackground", "colorGrid", "colorScaleText", "colorCrosshair", "colorBidLine", "colorAskLine", "colorPositionLong", "colorPositionShort", "colorOrderLine", "colorTpLine", "colorSlLine"] as const;
const keys = [...booleanKeys, ...colorKeys, "magnetMode", "activePlugins"];
const MAX_BYTES = 100_000;
const schema = z.strictObject({ format: z.literal("TradingNinjaPro.chart-preferences.v1"), savedAt: z.string().datetime(), preferences: z.record(z.string(), z.string().max(5000)).superRefine((p, ctx) => {
  for (const [key, value] of Object.entries(p)) {
    let valid = keys.includes(key);
    if ((booleanKeys as readonly string[]).includes(key)) valid &&= value === "true" || value === "false";
    if ((colorKeys as readonly string[]).includes(key)) valid &&= value === "" || /^#[0-9a-f]{3,8}$/i.test(value);
    if (key === "magnetMode") valid &&= ["none", "weak", "strong"].includes(value);
    if (key === "activePlugins") { try { const a: unknown = JSON.parse(value); valid &&= Array.isArray(a) && a.length <= 100 && a.every((x) => typeof x === "string" && x.length <= 100); } catch { valid = false; } }
    if (!valid) ctx.addIssue({ code: "custom", message: `Invalid chart preference: ${key}` });
  }
}) });
function readPrefs(storage: Storage): Record<string, string> {
  const parse = (s: string | null): Record<string, string> => {
    if (!s) return {};
    if (s.length > MAX_BYTES) throw new Error("Stored preferences exceed 100 KB.");
    const value: unknown = JSON.parse(s);
    if (!value || typeof value !== "object" || Array.isArray(value) || Object.values(value).some((x) => typeof x !== "string")) throw new Error("Stored preferences could not be read safely.");
    return value as Record<string, string>;
  };
  const scoped = parse(storage.getItem("trader_prefs:local-user"));
  return Object.keys(scoped).length ? scoped : parse(storage.getItem("trader_prefs"));
}
export function parseChartPreferencesBackup(text: string) {
  if (text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) throw new Error("Chart preferences backup exceeds 100 KB.");
  const value: unknown = JSON.parse(text); preflightBackup(value); return schema.parse(value);
}
export function exportChartPreferencesBackup(storage: Storage) {
  const stored = readPrefs(storage); const preferences = Object.fromEntries(Object.entries(stored).filter(([key]) => keys.includes(key)));
  const text = JSON.stringify({ format: "TradingNinjaPro.chart-preferences.v1", savedAt: new Date().toISOString(), preferences }, null, 2);
  parseChartPreferencesBackup(text); return text;
}
export async function restoreChartPreferences(storage: Storage, locks: LockManager | undefined, mode: Mode, text: string, isReady: () => boolean) {
  const backup = parseChartPreferencesBackup(text);
  if (!locks || !isReady()) throw new Error("A saved, locked account session is required before restoring chart preferences.");
  await locks.request(`TradingNinjaPro:${mode === "live" ? "demo" : "live"}`, { ifAvailable: true }, (lock) => {
    if (!lock) throw new Error("Close the other data-mode tab before restoring chart preferences.");
    if (!isReady()) throw new Error("The account session is no longer ready; preferences were not changed.");
    const current = readPrefs(storage);
    if (current.chartTemplateAutosave === "true") throw new Error("Disable native chart template autosave before restoring chart preferences.");
    // Keep the scoped object non-empty so a legacy preference object cannot
    // unexpectedly reappear after restoring an empty settings snapshot.
    current.chartTemplateAutosave = "false";
    for (const key of keys) delete current[key];
    storage.setItem("trader_prefs:local-user", JSON.stringify({ ...current, ...backup.preferences }));
  });
}
