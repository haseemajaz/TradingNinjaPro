import { useRef, useState } from "react";
import { downloadText } from "./ninja-workspace.ts";
import { exportChartPreferencesBackup, parseChartPreferencesBackup, restoreChartPreferences } from "./ninja-chart-preferences-backup.ts";
import type { LocalSession, LocalState, Mode } from "./ninja-session.ts";
export function NinjaChartPreferencesBackup({ session, state, mode }: { session: LocalSession; state: LocalState; mode: Mode }) {
  const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false); const file = useRef<HTMLInputElement>(null);
  const restore = async (input: HTMLInputElement) => {
    const selected = input.files?.[0]; if (!selected) return; setBusy(true); setMessage("");
    try {
      if (selected.size > 100_000) throw new Error("Chart preferences backup exceeds 100 KB.");
      const text = await selected.text(); const preview = parseChartPreferencesBackup(text);
      if (!window.confirm(`Restore ${Object.keys(preview.preferences).length} saved native chart settings from ${preview.savedAt}?\n\nThis replaces current native chart settings in BOTH live and demo modes, including resetting settings absent from the file. It does not restore indicators, timeframes, drawings, templates, theme, template linkage or third-party widgets. Export current settings first, close other app tabs, and disable chart template autosave.`)) return;
      await restoreChartPreferences(window.localStorage, navigator.locks, mode, text, () => session.getState().status === "ready"); window.location.reload();
    } catch (e) { setMessage(`Chart settings were not restored. ${e instanceof Error ? e.message : "Check the file and browser storage."}`); }
    finally { input.value = ""; setBusy(false); }
  };
  return <div className="tnp-backups"><h3>Native chart settings backups</h3><p>Chart settings are shared by both modes. This separate backup covers appearance, overlays, drawing behavior and enabled plugins. It excludes indicators, timeframes, drawings, templates, template linkage, theme and third-party widgets. Before restoring, disable chart template autosave on desktop and close other app tabs.</p><div className="tnp-inline-actions">
    <button disabled={busy} onClick={() => { try { downloadText("TradingNinjaPro-chart-settings.json", exportChartPreferencesBackup(window.localStorage)); setMessage("Chart settings backup downloaded."); } catch (e) { setMessage(`Export failed. ${e instanceof Error ? e.message : "Check browser storage."}`); } }}>Export chart settings</button>
    <button disabled={busy || state.status !== "ready"} onClick={() => file.current?.click()}>Restore chart settings</button>
    <input ref={file} type="file" accept=".json,application/json" aria-label="Restore native chart settings backup" onChange={(e) => { void restore(e.currentTarget); }} hidden />
  </div>{message && <p role="status">{message}</p>}</div>;
}
