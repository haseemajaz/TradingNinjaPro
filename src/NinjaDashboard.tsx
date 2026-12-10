import { snapshotNumber, snapshotPrice } from "./ninja-snapshot-format.ts";
import { NinjaSnapshotInspector } from "./NinjaSnapshotInspector.tsx";
import { NinjaChartPreferencesBackup } from "./NinjaChartPreferencesBackup.tsx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LazyPanel } from "./components/PanelBoundary.tsx";
import { ArrowUpRight, Download, LayoutGrid, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { MarketEmbed } from "./NinjaMarketChart.tsx";
import { NinjaAlerts } from "./NinjaAlerts.tsx";
import { NinjaTemplateBackup } from "./NinjaTemplateBackup.tsx";
import { NinjaDrawingBackup } from "./NinjaDrawingBackup.tsx";
import { NinjaIndicatorAlerts } from "./NinjaIndicatorAlerts.tsx";
import type { IndicatorStatuses } from "./ninja-indicator-alerts.ts";
import { ASSET_CATALOG, downloadText, type ScannerSettings, type Workspace } from "./ninja-workspace.ts";
import { backupAgeLabel, backupDue } from "./ninja-session.ts";
import type { LocalSession, LocalState } from "./ninja-session.ts";
import type { OpenChartsAdapter } from "./adapter/types.ts";
import { uid } from "./lib/uid.ts";
import { snapshotIsStale, technicalSnapshot, type TechnicalSnapshot } from "./ninja-technical-snapshot.ts";
import { useTradingStore } from "./services/store.tsx";
import * as engine from "./services/demo/engine.ts";
import { DEMO_CHANNELS, subscribeChannel } from "./services/demo/bus.ts";
import { quoteIsFresh, type FeedHealth, type SymbolFeedStatus } from "./ninja-live.ts";

// Whether the browser has agreed to protect this origin's storage from
// automatic eviction, and how much the origin uses (v45 F1). Silent when
// the browser cannot report either — no alarming placeholder, no guess.
export function StoragePersistence({ session }: { session: LocalSession }) {
  const [info, setInfo] = useState<{ persisted: boolean | null; usage: number | null; quota: number | null } | null>(null);
  useEffect(() => { let live = true; void session.storageInfo().then((next) => { if (live) setInfo(next); }); return () => { live = false; }; }, [session]);
  if (!info || (info.persisted === null && info.usage === null)) return null;
  const size = (n: number) => n >= 1_000_000_000 ? `${(n / 1_000_000_000).toFixed(1)} GB` : `${(n / 1_000_000).toFixed(1)} MB`;
  return <p role="status">{info.persisted === true
    ? "Browser storage is persistent: this browser has agreed not to clear the local account automatically."
    : info.persisted === false
      ? "Browser storage is not persistent: this browser may clear the local account after a period away. Export a backup regularly; bookmarking or installing the app helps the browser keep it."
      : ""}{info.usage !== null ? ` Site data for this app currently uses about ${size(info.usage)}${info.quota ? ` of ${size(info.quota)} available` : ""}.` : ""}</p>;
}

// Session health (v47 D): the local-first facts a user actually wonders
// about — does this tab own the account, will the browser keep it, how
// big is the record, when did it last save — in one compact strip. The
// detail lines stay where they were (StoragePersistence's estimate
// prose, BackupControls' gauge); this is the glanceable summary.
export function SessionHealth({ session, state }: { session: LocalSession; state: LocalState }) {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => { let live = true; void session.storageInfo().then((info) => { if (live) setPersisted(info.persisted); }); return () => { live = false; }; }, [session]);
  const usage = session.storageUsage();
  const ownership = state.status === "ready" ? "This tab owns the account"
    : state.status === "busy" ? "Another tab owns the account"
    : state.status === "blocked" ? "Locked — the stored record needs attention"
    : state.status === "memory-only" ? "Not saving — storage unavailable"
    : "Checking…";
  const lastExport = session.lastBackupExport();
  const exportDue = backupDue(lastExport, state.savedAt, new Date());
  return <>
    <dl className="tnp-health" aria-label="Session health">
      <div><dt>Ownership</dt><dd>{ownership}</dd></div>
      <div><dt>Persistence</dt><dd>{persisted === null ? "Unknown" : persisted ? "Durable storage granted" : "Not granted — eviction possible"}</dd></div>
      <div><dt>Account record</dt><dd>{usage.bytes > 0 ? `~${(usage.bytes / 1_000_000).toFixed(2)} MB of ${(usage.limit / 1_000_000).toFixed(0)} MB` : "—"}</dd></div>
      <div><dt>Last saved</dt><dd>{state.savedAt ? new Date(state.savedAt).toLocaleTimeString() : "Not yet"}</dd></div>
      <div><dt>Last backup</dt><dd>{backupAgeLabel(lastExport, new Date())}</dd></div>
    </dl>
    {exportDue && <p role="status">{lastExport
      ? "Your last backup is over a month old and the account has changed since — export a fresh one below."
      : "No backup has been exported on this device yet — export one below so a browser cleanup cannot take the account with it."}</p>}
  </>;
}

// The busy tab's read-only mirror (v45 F8): instead of a dead end, the
// second tab can look at the account the owner tab is holding — balance,
// positions, plans — read straight from storage. It cannot trade, edit
// or save; a banner says so, and Refresh re-reads the owner's latest save.
export function ReadOnlyMirror({ session }: { session: LocalSession }) {
  const [open, setOpen] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [peek, setPeek] = useState<Awaited<ReturnType<LocalSession["peekAccount"]>>>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!open) return;
    let live = true;
    void session.peekAccount().then((next) => { if (live) { setPeek(next); setLoaded(true); } });
    return () => { live = false; };
  }, [open, nonce, session]);
  if (!open) return <button onClick={() => setOpen(true)}>View a read-only copy of the account</button>;
  const money = (n: number) => n.toLocaleString(undefined, { style: "currency", currency: "USD" });
  return <div className="tnp-mirror">
    <p role="status"><strong>Read-only copy</strong>{peek ? ` — as saved ${new Date(peek.savedAt).toLocaleString()}` : ""}. This tab cannot trade or save while the account is open in another tab.</p>
    <button onClick={() => { setLoaded(false); setNonce((n) => n + 1); }}>Refresh the copy</button>
    {!loaded ? <p role="status">Reading the saved account…</p> : !peek ? <p role="status">No readable saved account was found in this browser.</p> : <>
      <dl className="tnp-mirror-summary">
        <div><dt>Balance</dt><dd>{money(peek.balance)}</dd></div>
        <div><dt>Open positions</dt><dd>{peek.positions.length}</dd></div>
        <div><dt>Order records</dt><dd>{peek.orders}</dd></div>
        <div><dt>Closed trades</dt><dd>{peek.closed}</dd></div>
        <div><dt>Journal entries</dt><dd>{peek.journal}</dd></div>
        <div><dt>Price & RSI alerts</dt><dd>{peek.alerts}</dd></div>
      </dl>
      {peek.positions.length > 0 && <div className="tnp-table-scroll" tabIndex={0}><table className="tnp-table"><caption>Open positions (read-only)</caption><thead><tr><th>Symbol</th><th>Side</th><th>Quantity</th><th>Entry</th><th>Unrealised</th></tr></thead><tbody>{peek.positions.map((p, i) => <tr key={i}><td>{p.symbol}</td><td>{p.side}</td><td>{p.quantity}</td><td>{p.entryPrice}</td><td>{money(p.unrealizedPnl)}</td></tr>)}</tbody></table></div>}
      {peek.plans.length > 0 && <><h3>Saved plans</h3><ul>{peek.plans.map((p, i) => <li key={i}>{p.name} — {p.asset} · {p.side} · {p.timeframe}</li>)}</ul></>}
    </>}
  </div>;
}

export function BackupControls({ session, state }: { session: LocalSession; state: LocalState }) {
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  // Cheap length read, derived during render: this component re-renders
  // whenever the session state (incl. savedAt) changes, so it stays current.
  const usage = session.storageUsage();
  const restore = async (input: HTMLInputElement) => {
    const selected = input.files?.[0]; if (!selected) return;
    try {
      if (selected.size > 4_000_000) throw new Error("Backup exceeds 4 MB.");
      const text = await selected.text();
      const preview = session.inspectBackup(text);
      if (!window.confirm(`Restore ${preview.mode} backup saved ${preview.savedAt}?\nBalance: ${preview.balance.toLocaleString(undefined, { style: "currency", currency: "USD" })}\n${preview.positions} positions, ${preview.orders} order records, ${preview.closed} closes, ${preview.journal} journal entries, ${preview.plans} plans, ${preview.reviews} reviews and ${preview.alerts} price alerts and ${preview.indicatorAlerts} RSI alerts.\n\nThis replaces this mode’s saved account and workspace. Export a current backup first. Other modes are not changed; chart drawings and theme are excluded.`)) return;
      await session.importBackup(text); window.location.reload();
    } catch (e) { setMessage(e instanceof Error ? e.message : "Backup could not be restored."); }
    finally { input.value = ""; }
  };
  return <div className="tnp-backups"><div className="tnp-inline-actions">
    <button disabled={state.status === "busy" || state.status === "blocked"} onClick={() => { try { downloadText("TradingNinjaPro-local-backup.json", session.exportBackup()); session.noteBackupExported(); setMessage("Backup downloaded. Keep it private; it includes your notes and practice trades."); } catch (e) { setMessage(e instanceof Error ? e.message : "Backup failed."); } }}><Download size={16} /> Backup</button>
    <button disabled={state.status === "busy"} onClick={() => file.current?.click()}><Upload size={16} /> Restore</button>
    <input ref={file} type="file" accept=".json,application/json" aria-label="Restore local account backup" onChange={(e) => { void restore(e.currentTarget); }} hidden />
    <button disabled={state.status === "busy"} onClick={() => { if (window.confirm("Reset this mode’s financial practice account to $100,000 and remove all positions, orders, fills and closed history? Watchlists, plans and journal notes remain.")) { try { session.resetAccount(); window.location.reload(); } catch (e) { setMessage(e instanceof Error ? e.message : "Reset failed."); } } }}>Reset practice account</button>
  </div><p>Backup contains this mode’s account, journal, watchlists, chart selections, plans, reviews, price alerts and RSI alerts. It excludes chart drawings, theme and third-party widget preferences. No cloud sync.</p>{usage.bytes > 0 && <p role="status">Saved backup: ~{(usage.bytes / 1_000_000).toFixed(2)} MB of the {(usage.limit / 1_000_000).toFixed(0)} MB local limit.{usage.bytes > usage.limit * 0.75 && <b> Getting close to the limit — download a backup; if saving starts to fail, resetting older financial history is the recovery.</b>}</p>}{usage.otherBytes > 0 && <p role="status">Drawings & chart templates on this device: ~{(usage.otherBytes / 1_000_000).toFixed(2)} MB (stored separately from the account backup; export drawings from the terminal to move them).</p>}{message && <p role="status">{message}</p>}</div>;
}


// ── v35 code-splitting ─────────────────────────────────────────────────────
// The backtest suite (eight analysis sub-panels) and the performance review
// sit below the fold on the dashboard. They load as their own chunks while
// the watchlists, scanner and alerts above them paint first. They render
// through LazyPanel (v44 F5): a failed chunk import degrades that panel
// with an in-place retry instead of replacing the whole dashboard via the
// shell boundary.
const loadPerformance = () => import("./NinjaPerformance.tsx").then((m) => ({ default: m.NinjaPerformance }));
const loadJournalReview = () => import("./NinjaJournalReview.tsx").then((m) => ({ default: m.NinjaJournalReview }));
const loadBacktest = () => import("./NinjaBacktest.tsx").then((m) => ({ default: m.NinjaBacktest }));

function PanelLoading({ label }: { label: string }) {
  return <section className="tnp-panel" role="status">{label}</section>;
}

type ScanRow = { id: string; analysis?: TechnicalSnapshot; trend?: string; error?: string };
// Retain the request gate across dashboard unmounts within this app session.
// A reload or a separate browser session is outside this in-memory safeguard.
const scanGates = new WeakMap<OpenChartsAdapter, { lastScan: number | null; inFlight: boolean; pending: number }>();
const SCAN_REQUEST_TIMEOUT_MS = 15_000;
export function CryptoScanner({ adapter, demo, onOpen, settings, onSettings }: { adapter: OpenChartsAdapter; demo: boolean; onOpen: (id: string) => void; settings: ScannerSettings; onSettings: (settings: ScannerSettings) => void }) {
  const [rows, setRows] = useState<ScanRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [scanInfo, setScanInfo] = useState<{ time: number; evaluatedAt: number; timeframe: ScannerSettings["timeframe"] } | null>(null);
  const [selected, setSelected] = useState("");
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (!scanInfo) return;
    const refresh = () => setClock(Date.now());
    const timer = setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh); document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [scanInfo]);
  const [message, setMessage] = useState("");
  const requestVersion = useRef(0);
  const previousContext = useRef({ adapter, demo });
  useLayoutEffect(() => {
    if (previousContext.current.adapter !== adapter || previousContext.current.demo !== demo) {
      setRows([]); setScanInfo(null); setSelected(""); setBusy(false);
      setMessage("Data source changed. Run a new scan for this source.");
    }
    previousContext.current = { adapter, demo };
    const versionRef = requestVersion;
    return () => { versionRef.current++; };
  }, [adapter, demo]);
  const scan = async () => {
    const gate = scanGates.get(adapter) ?? { lastScan: null, inFlight: false, pending: 0 };
    scanGates.set(adapter, gate);
    if (gate.inFlight) { setMessage("A scan is already running in this session."); return; }
    if (gate.pending > 0) { setMessage("Earlier scan requests are still pending. Wait for them to finish before scanning again; the timeout does not cancel provider requests."); return; }
    if (gate.lastScan != null && Date.now() - gate.lastScan < 60_000) { setMessage("Wait at least one minute between scans to respect provider limits."); return; }
    gate.inFlight = true; gate.lastScan = Date.now(); setBusy(true); setMessage("");
    const version = ++requestVersion.current;
    const timeframe = settings.timeframe;
    const cutoff = Date.now();
    try {
      const result = await Promise.all(ASSET_CATALOG.filter((a) => a.market === "crypto").map(async (a): Promise<ScanRow> => {
        gate.pending++;
        const raw = Promise.resolve().then(() => adapter.marketData.getCandles({ symbol: a.id, timeframe, limit: 100 }));
        void raw.then(() => { gate.pending--; }, () => { gate.pending--; });
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const data = await Promise.race([raw, new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("Timed out after 15 seconds; the provider request may still be pending.")), SCAN_REQUEST_TIMEOUT_MS);
          })]);
          const analysis = technicalSnapshot(data, timeframe, cutoff);
          return { id: a.id, analysis, trend: analysis.close > analysis.sma20 ? "Above SMA 20" : analysis.close < analysis.sma20 ? "Below SMA 20" : "At SMA 20" };
        } catch (error) { return { id: a.id, error: `Unavailable — ${error instanceof Error ? error.message : "provider access, rate limits or history"}` }; }
        finally { clearTimeout(timer); }
      }));
      if (requestVersion.current === version) {
        const completedAt = Date.now(); setRows(result); setClock(completedAt); setScanInfo({ time: completedAt, evaluatedAt: cutoff, timeframe });
      }
    } finally { if (requestVersion.current === version) setBusy(false); gate.inFlight = false; }
  };
  const isStale = (r: ScanRow) => !!(r.analysis && scanInfo && (r.analysis.stale || snapshotIsStale(r.analysis.barTime, scanInfo.timeframe, clock)));
  const inspected = rows.find((r) => r.id === selected && r.analysis) ?? rows.find((r) => r.analysis);
  const shown = rows.filter((r) => r.error || isStale(r) || settings.filter === "all" || (settings.filter === "above" && r.trend === "Above SMA 20") || (settings.filter === "below" && r.trend === "Below SMA 20") || (settings.filter === "low-rsi" && r.analysis?.rsi != null && r.analysis.rsi < settings.rsiThreshold) || (settings.filter === "high-rsi" && r.analysis?.rsi != null && r.analysis.rsi > settings.rsiThreshold)).sort((a, b) => {
    if (a.error || b.error) return Number(!!a.error) - Number(!!b.error) || a.id.localeCompare(b.id);
    if (settings.sort === "rsi-low") return (a.analysis?.rsi ?? Infinity) - (b.analysis?.rsi ?? Infinity) || a.id.localeCompare(b.id);
    if (settings.sort === "rsi-high") return (b.analysis?.rsi ?? -Infinity) - (a.analysis?.rsi ?? -Infinity) || a.id.localeCompare(b.id);
    return a.id.localeCompare(b.id);
  });
  const change = (patch: Partial<ScannerSettings>) => onSettings({ ...settings, ...patch });
  return <section className="tnp-panel tnp-scanner" aria-labelledby="scanner-title"><div className="tnp-section-heading"><div><span className="tnp-eyebrow">NATIVE DATA TOOLS</span><h2 id="scanner-title">Crypto technical snapshot</h2></div><button disabled={busy} onClick={() => { void scan(); }}><RefreshCw size={16} />{busy ? "Scanning…" : "Scan 6 pairs"}</button></div>
    <p>Completed candles · RSI 14, SMA 20, EMA 50, ATR 14 and MACD (12, 26, 9) · {demo ? "historical demo data with shifted dates, not live" : "Binance USDT markets"}. Manual snapshot, not a recommendation or backtest.</p>
    <div className="tnp-inline-actions"><label>Timeframe<select value={settings.timeframe} disabled={busy} onChange={(e) => change({ timeframe: e.target.value as ScannerSettings["timeframe"] })}>{["15m", "1h", "4h", "1d"].map((t) => <option key={t}>{t}</option>)}</select></label><label>Filter<select value={settings.filter} onChange={(e) => change({ filter: e.target.value as ScannerSettings["filter"] })}><option value="all">All pairs</option><option value="above">Close above SMA 20</option><option value="below">Close below SMA 20</option><option value="low-rsi">RSI below threshold</option><option value="high-rsi">RSI above threshold</option></select></label><label>RSI threshold<select value={settings.rsiThreshold} onChange={(e) => change({ rsiThreshold: Number(e.target.value) })}>{[20, 30, 40, 50, 60, 70, 80].map((v) => <option key={v} value={v}>{v}</option>)}</select></label><label>Sort<select value={settings.sort} onChange={(e) => change({ sort: e.target.value as ScannerSettings["sort"] })}><option value="symbol">Pair</option><option value="rsi-low">RSI lowest first</option><option value="rsi-high">RSI highest first</option></select></label></div>
    {scanInfo && <><p role="status">Last scan: {new Date(scanInfo.time).toLocaleString()} · {scanInfo.timeframe} candles{settings.timeframe !== scanInfo.timeframe ? " · timeframe changed; scan again for new results" : ""}. Data is a snapshot, not continuously updated.</p><div className="tnp-inline-actions tnp-snapshot-actions">{inspected && <a href="#snapshot-detail">Inspect a pair</a>}<a href="#snapshot-results">View all pairs</a><button onClick={() => downloadText("TradingNinjaPro-technical-snapshot.json", JSON.stringify({ format: "TradingNinjaPro.technical-snapshot.v4", scannedAt: new Date(scanInfo.time).toISOString(), timeframe: scanInfo.timeframe, evaluatedAt: new Date(scanInfo.evaluatedAt).toISOString(), dataMode: demo ? "historical-demo-shifted" : "binance-public-history", methodology: "Completed bars only, up to 100. SMA 20, EMA 50, Wilder RSI 14 and ATR 14, MACD 12/26/9. ATR percent = ATR/close*100. Twenty-bar range includes latest completed bar; range position = (close - low20) / (high20 - low20) * 100 and is null for zero range. Close vs SMA20 percent = (close - SMA20) / SMA20 * 100. One-bar change compares prior close. Twenty-bar return compares the latest close with the close 20 bars earlier. Twenty-bar log volatility is the population standard deviation of 20 consecutive close-to-close log returns multiplied by 100; per bar, not annualized. Both use 21 completed closes and are null if nonfinite. Bollinger bands 20/2 use population deviation; %B is undefined at zero width. Relative volume compares the latest bar with the preceding 20 bars and is null for missing or zero-baseline volume. History sensitivity compares EMA 50 and RSI 14 using the last 50 completed bars with the displayed values using up to 100. EMA difference is (short - displayed) / displayed * 100; RSI difference is short minus displayed in points. It is null when only 50 bars are available, and individual nonfinite differences are null. This is not accuracy or convergence. Stale in each result is evaluated at scan start; filters do not affect this export. This is not a recommendation or prediction.", results: rows }, null, 2))}>Export all snapshot results (JSON)</button></div></>}
    {busy && <p role="status" className="tnp-scan-progress">Scanning six pairs. {scanInfo ? "Previous results remain below until this scan completes." : "Each request has a 15-second wait limit."}</p>}
    {message && <p role="status">{message}</p>}
    {scanInfo && <section className="tnp-snapshot-coverage" aria-labelledby="snapshot-coverage-title">
      <div><span className="tnp-eyebrow">SCAN COVERAGE</span><h3 id="snapshot-coverage-title">What this snapshot includes</h3><p>All six pairs, regardless of the selected filter. Stale pairs are included in analyzed.</p></div>
      <dl><div><dt>Analyzed</dt><dd>{rows.filter((r) => r.analysis).length} <span>/ {rows.length}</span></dd></div><div><dt>Stale now</dt><dd>{rows.filter(isStale).length}</dd></div><div><dt>Unavailable</dt><dd>{rows.filter((r) => !r.analysis).length}</dd></div></dl>
      <p className="tnp-coverage-note">Freshness does not guarantee data accuracy. Timed-out provider requests may still be pending; no automatic retry is made.</p>
    </section>}
    <p className="tnp-analysis-note">Up to 100 bars per calculation; EMA and Wilder indicators depend on available history. ATR is shown as a percentage of close; MACD histogram is in USDT. The 20-bar range includes the latest completed bar. Stale rows remain visible regardless of filter; freshness is rechecked every 30 seconds while this page is open. Data gaps or invalid candles are rejected. Displayed figures are rounded; filtering and sorting use unrounded values. Inspect a pair to view underlying numbers.</p>
    {scanInfo && inspected && <NinjaSnapshotInspector rows={rows} selected={inspected.id} onSelect={setSelected} timeframe={scanInfo.timeframe} demo={demo} staleNow={isStale(inspected)} changed={settings.timeframe !== scanInfo.timeframe} />}
    <div id="snapshot-results" className="tnp-table-scroll" tabIndex={0} aria-label="Technical snapshot results"><table><thead><tr><th>Pair / data status</th><th>Close · 1-bar change</th><th>RSI 14</th><th>Trend context</th><th>ATR 14 / close</th><th>MACD histogram</th><th>20-bar low – high</th><th>Bar opened (UTC{demo ? ", shifted" : ""})</th></tr></thead><tbody>{shown.map((r) => { const a = r.analysis; return <tr key={r.id}><td><span className="tnp-mobile-label">Pair / data status</span><button onClick={() => onOpen(r.id)}>{r.id.replace("USD", "/USDT")}</button><small>{r.error ?? (isStale(r) ? "Stale now — scan again" : `${a?.bars ?? 0} completed bars`)}</small></td><td><span className="tnp-mobile-label">Close · 1-bar change</span>{a ? <>{snapshotPrice(a.close)}<small>{snapshotNumber(a.changePercent, 2, true)}% from prior close</small></> : "Unavailable"}</td><td><span className="tnp-mobile-label">RSI 14</span>{a ? snapshotNumber(a.rsi, 1) : "—"}</td><td><span className="tnp-mobile-label">Trend context</span>{a ? <>{r.trend}<small>EMA 50: {snapshotPrice(a.ema50)}</small></> : "—"}</td><td><span className="tnp-mobile-label">ATR 14 / close</span>{a ? `${snapshotNumber(a.atrPercent, 2)}%` : "—"}</td><td><span className="tnp-mobile-label">MACD histogram</span>{a ? snapshotPrice(a.macdHistogram) : "—"}</td><td><span className="tnp-mobile-label">20-bar low – high</span>{a ? `${snapshotPrice(a.low20)} – ${snapshotPrice(a.high20)}` : "—"}</td><td><span className="tnp-mobile-label">Bar opened (UTC{demo ? ", shifted" : ""})</span>{a ? new Date(a.barTime * 1000).toISOString().replace("T", " ").slice(0, 16) : "—"}</td></tr>; })}</tbody></table></div>
    {!rows.length && <div className="tnp-empty">Run a scan to calculate indicators from available historical candles. Six requests per scan; no continuous background scanning.</div>}
    {rows.length > 0 && shown.length === 0 && <div className="tnp-empty">No pairs match this filter. Missing data is not treated as a match.</div>}
  </section>;
}

export function NinjaDashboard({ session, state, dark, adapter, demo, health, getSymbolStatus, indicatorStatuses, onOpen, onPlanner }: {
  session: LocalSession; state: LocalState; dark: boolean; adapter: OpenChartsAdapter; demo: boolean; health: FeedHealth;
  getSymbolStatus?: (symbol: string, now?: number) => SymbolFeedStatus;
  indicatorStatuses: IndicatorStatuses; onOpen: (id: string) => void; onPlanner: () => void;
}) {
  const w = state.workspace;
  const active = w.lists.find((l) => l.id === w.activeList)!;
  const ticks = useTradingStore((s) => s.ticks);
  const [snapshot, setSnapshot] = useState(() => engine.exportPaperSnapshot());
  const [newList, setNewList] = useState("");
  const [query, setQuery] = useState("");
  const [assetToAdd, setAssetToAdd] = useState<string>("BTCUSD");
  const [error, setError] = useState("");
  // v39: event-driven instead of a 1.5 s poll. exportPaperSnapshot() deep-
  // clones the whole account (fills + closed history included), so polling
  // cloned it ~40x a minute even when nothing had changed. The engine
  // publishes every state change on the demo bus (account incl. equity,
  // positions, orders); refresh on those, coalesced to at most one clone
  // per 1.5 s during bursts, with a 30 s safety poll and a refresh when the
  // tab becomes visible again.
  useEffect(() => {
    let last = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => { last = Date.now(); setSnapshot(engine.exportPaperSnapshot()); };
    const onEvent = () => {
      const wait = 1500 - (Date.now() - last);
      if (wait <= 0) refresh();
      else if (timer === undefined) timer = setTimeout(() => { timer = undefined; refresh(); }, wait);
    };
    const offs = [DEMO_CHANNELS.account, DEMO_CHANNELS.positions, DEMO_CHANNELS.orders].map((ch) => subscribeChannel(ch, onEvent));
    const safety = setInterval(refresh, 30_000);
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { offs.forEach((off) => off()); clearInterval(safety); if (timer !== undefined) clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);
  const update = (next: Workspace) => { try { session.updateWorkspace(next); setError(""); return true; } catch { setError("Workspace could not be saved. Check list names and the storage status."); return false; } };
  const upgradeCosts = () => { if (window.confirm("Upgrade this account to the v2 execution model? Fills from now on include 10 bps commission and 5 bps adverse slippage per fill. Open positions keep their current entry price, margin and costs — nothing is re-priced.")) { engine.upgradeExecutionModel(); setSnapshot(engine.exportPaperSnapshot()); } };
  const addList = () => {
    if (!newList.trim()) return;
    if (w.lists.length >= 8) { setError("Up to eight watchlists can be saved."); return; }
    const list = { id: uid(), name: newList.trim(), assets: [] as string[] };
    update({ ...w, lists: [...w.lists, list], activeList: list.id }); setNewList("");
  };
  const matches = ASSET_CATALOG.filter((a) => active.assets.includes(a.id) && `${a.id} ${a.name} ${a.market}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="tnp-dashboard">
    <section className="tnp-workspace-intro"><div><span className="tnp-eyebrow">YOUR RESEARCH DESK / V0.6</span><h1>Know your markets.<br />Own your process.</h1><p>One workspace for watchlists, market context and disciplined practice. {demo ? "Historical demo account" : "Live-data practice account"} · {state.status === "ready" ? "saved locally" : "temporary storage"}.</p></div><button className="tnp-primary" onClick={onPlanner}>Build a strategy checklist <ArrowUpRight size={18} /></button></section>
    <nav className="tnp-quicknav" aria-label="Dashboard sections"><span>Jump to</span><a href="#watchlists-title">Watchlists</a><a href="#scanner-title">Technical snapshot</a><a href="#performance-title">Performance</a><a href="#journal-title">Journal</a><a href="#backtest-title">Backtest</a><a href="#backup-title">Backups</a></nav>
    <div className="tnp-account-cards"><div><span>Paper balance</span><strong>{snapshot.account.balance.toLocaleString(undefined, { style: "currency", currency: "USD" })}</strong><small>Simulated funds · not withdrawable</small></div><div><span>Open positions</span><strong>{snapshot.positions.length}</strong><small>Marked only while fresh ticks arrive</small></div><div><span>Closed records</span><strong>{snapshot.closed.length}</strong><small>Includes partial closes · saved history</small></div></div>
    {snapshot.executionModel.version === 2
      ? <p className="tnp-fine">Execution model <b>v2</b> · {snapshot.executionModel.commissionBps} bps commission · {snapshot.executionModel.slippageBps} bps adverse slippage per fill · 100× leverage · funding not charged. Realised P&amp;L is shown after commission.</p>
      : <div className="tnp-inline-actions"><p>Execution model <b>v1</b>: midpoint fills, zero commission. New accounts start on v2 (10 bps commission, 5 bps adverse slippage per fill).</p><button onClick={upgradeCosts}>Upgrade to v2 costs</button></div>}
    <section className="tnp-panel" aria-labelledby="watchlists-title"><div className="tnp-section-heading"><div><span className="tnp-eyebrow">FOLLOW WHAT MATTERS</span><h2 id="watchlists-title">Your watchlists</h2></div><span>{w.lists.length} / 8 lists</span></div>
      <div className="tnp-list-tabs" aria-label="Saved watchlists">{w.lists.map((l) => <button key={l.id} aria-pressed={l.id === active.id} onClick={() => update({ ...w, activeList: l.id })}>{l.name}<span>{l.assets.length}</span></button>)}</div>
      <form className="tnp-inline-actions" onSubmit={(e) => { e.preventDefault(); addList(); }}><label>New watchlist<input maxLength={50} value={newList} placeholder="e.g. Macro focus" onChange={(e) => setNewList(e.target.value)} /></label><button type="submit"><Plus size={16} /> Create list</button><button type="button" disabled={w.lists.length === 1} onClick={() => { if (window.confirm(`Delete “${active.name}”?`)) update({ ...w, lists: w.lists.filter((l) => l.id !== active.id), activeList: w.lists.find((l) => l.id !== active.id)!.id }); }}><Trash2 size={16} /> Delete list</button></form>
      <div className="tnp-inline-actions"><label>Add instrument<select value={assetToAdd} onChange={(e) => setAssetToAdd(e.target.value)}>{ASSET_CATALOG.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.market}</option>)}</select></label><button onClick={() => { if (!active.assets.includes(assetToAdd)) update({ ...w, lists: w.lists.map((l) => l.id === active.id ? { ...l, assets: [...l.assets, assetToAdd] } : l) }); }}><Plus size={16} /> Add</button><label>Search this list<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, symbol or market" /></label></div>
      {error && <p role="alert">{error}</p>}
      <div className="tnp-table-scroll tnp-watchlist-table" tabIndex={0} aria-label="Watchlist instruments"><table><thead><tr><th>Instrument</th><th>Market</th><th>Quote / availability</th><th>Workspace</th><th><span className="tnp-sr-only">Remove</span></th></tr></thead><tbody>{matches.map((a) => {
        const t = ticks[a.id]; const fresh = !!t && quoteIsFresh(t.timestamp);
        const streamStatus = getSymbolStatus?.(a.id) ?? "waiting";
        return <tr key={a.id}><td><span className="tnp-mobile-label">Instrument</span><b>{a.name}</b><small>{a.market === "crypto" ? a.id.replace("USD", "/USDT") : a.id}</small></td><td><span className="tnp-mobile-label">Market</span>{a.market === "metals" ? "Metals" : a.market}</td><td><span className="tnp-mobile-label">Quote / availability</span>{a.market === "crypto" ? fresh && (demo || (health === "live" && streamStatus === "fresh")) ? <><b>{((t.bid + t.ask) / 2).toLocaleString(undefined, { maximumFractionDigits: 5 })}</b><small>{demo ? "Historical replay · not live" : "Stream midpoint · USDT · received within 20s"}</small></> : demo ? "Waiting / stale replay quote" : streamStatus === "stale" ? "Stale pair quote · new orders / manual closes paused" : streamStatus === "reconnecting" ? "Reconnecting · new orders / manual closes paused" : streamStatus === "offline" ? "Offline · new orders / manual closes paused" : "Waiting for pair quote · new orders / manual closes paused" : "Embedded chart · provider-dependent delays"}</td><td><button aria-label={`Open ${a.name}`} onClick={() => onOpen(a.id)}>Open <ArrowUpRight size={14} /></button></td><td><button aria-label={`Remove ${a.name} from watchlist`} onClick={() => update({ ...w, lists: w.lists.map((l) => l.id === active.id ? { ...l, assets: l.assets.filter((id) => id !== a.id) } : l) })}><XIcon /></button></td></tr>;
      })}</tbody></table></div>
      {!matches.length && <div className="tnp-empty">No instruments found. Add a market above or clear the search.</div>}
    </section>
    <section className="tnp-panel" aria-labelledby="multi-title"><div className="tnp-section-heading"><div><span className="tnp-eyebrow">CONTEXT, SIDE BY SIDE</span><h2 id="multi-title">Multi-chart desk</h2></div><label>Chart layout<select value={w.chartCount} onChange={(e) => update({ ...w, chartCount: Number(e.target.value) as 1 | 2 | 4 })}><option value={1}>Single chart</option><option value={2}>Two charts</option><option value={4}>Four charts</option></select></label></div><p>Shared controls apply symbols and an initial timeframe to these TradingView embeds. Timeframe or cursor changes made inside a widget are not synchronized. Charts are display-only, separate from paper execution, and require external-content opt-in.</p><div className="tnp-inline-actions"><label className="tnp-checkbox"><input type="checkbox" checked={w.linkChartSymbols} onChange={(e) => update({ ...w, linkChartSymbols: e.target.checked, chartAssets: e.target.checked ? w.chartAssets.map(() => w.chartAssets[0]!) : w.chartAssets })} />Link chart symbol selectors</label><label>Apply timeframe to all<select value={w.chartInterval} onChange={(e) => update({ ...w, chartInterval: e.target.value as Workspace["chartInterval"] })}><option value="15">15 minutes</option><option value="60">1 hour</option><option value="240">4 hours</option><option value="D">1 day</option></select></label></div>
      <div className={`tnp-chart-grid tnp-charts-${w.chartCount}`}>{w.chartAssets.slice(0, w.chartCount).map((id, i) => { const a = ASSET_CATALOG.find((asset) => asset.id === id)!; return <section className="tnp-grid-chart" key={i}><label>Chart {i + 1}<select value={id} onChange={(e) => update({ ...w, chartAssets: w.chartAssets.map((old, j) => w.linkChartSymbols || j === i ? e.target.value : old) })}>{ASSET_CATALOG.map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}</select></label><div className="tnp-chart-card"><MarketEmbed symbol={a.chart} dark={dark} interval={w.chartInterval} allowSymbolChange={!w.linkChartSymbols} /></div></section>; })}</div>
    </section>
    <LazyPanel label="Performance review" loadingFallback={<PanelLoading label="Loading performance review…" />} load={loadPerformance} panelProps={{ records: snapshot.closed, balance: snapshot.account.balance, workspace: w, onUpdate: update }} />
    <LazyPanel label="Journal review" loadingFallback={<PanelLoading label="Loading journal review…" />} load={loadJournalReview} panelProps={{ entries: session.journalEntries() }} />
    <LazyPanel label="Backtest" loadingFallback={<PanelLoading label="Loading the backtest…" />} load={loadBacktest} panelProps={{ plans: w.plans, adapter, demo }} />
    <NinjaAlerts workspace={w} onUpdate={update} demo={demo} />
    <NinjaIndicatorAlerts workspace={w} onUpdate={update} demo={demo} statuses={indicatorStatuses} />
    <CryptoScanner adapter={adapter} demo={demo} onOpen={onOpen} settings={w.scanner} onSettings={(scanner) => update({ ...w, scanner })} />
    <section className="tnp-panel"><div className="tnp-section-heading"><div><span className="tnp-eyebrow">YOUR DATA, YOUR DEVICE</span><h2 id="backup-title">Local account & backups</h2></div><LayoutGrid size={24} /></div><p role="status">{state.message}{state.savedAt ? ` · last saved ${new Date(state.savedAt).toLocaleTimeString()}` : ""}. Live and historical-demo accounts are separate. Clearing site data removes local saves. Browser-origin changes do not migrate data: export before moving from this preview to 20i.</p><SessionHealth session={session} state={state} /><StoragePersistence session={session} /><BackupControls session={session} state={state} /><NinjaDrawingBackup session={session} state={state} mode={demo ? "demo" : "live"} /><NinjaTemplateBackup session={session} state={state} mode={demo ? "demo" : "live"} /><NinjaChartPreferencesBackup session={session} state={state} mode={demo ? "demo" : "live"} /></section>
  </div>;
}
function XIcon() { return <span aria-hidden="true">×</span>; }
