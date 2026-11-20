import { useEffect, useState } from "react";
import { uid } from "./lib/uid.ts";
import { ASSET_CATALOG, IndicatorAlertSchema, type IndicatorAlert, type Workspace } from "./ninja-workspace.ts";
import { indicatorReadingIsStale, indicatorStatusForAlert, type IndicatorStatuses } from "./ninja-indicator-alerts.ts";

export function NinjaIndicatorAlerts({ workspace, onUpdate, demo, statuses }: { workspace: Workspace; onUpdate: (w: Workspace) => boolean; demo: boolean; statuses: IndicatorStatuses }) {
  const [asset, setAsset] = useState("BTCUSD");
  const [timeframe, setTimeframe] = useState<IndicatorAlert["timeframe"]>("1h");
  const [direction, setDirection] = useState<"above" | "below">("above");
  const [threshold, setThreshold] = useState("70");
  const [message, setMessage] = useState("");
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setClock(Date.now());
    const timer = setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh); document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  const stale = (a: IndicatorAlert) => {
    const status = indicatorStatusForAlert(statuses, a);
    return !a.firedAt && status?.bar != null && indicatorReadingIsStale(status.bar, a.timeframe, clock);
  };
  const add = () => {
    if (workspace.indicatorAlerts.length >= 20) { setMessage("Up to 20 RSI alerts can be saved. Delete old alerts first."); return; }
    const parsed = IndicatorAlertSchema.safeParse({ id: uid(), asset, timeframe, direction, threshold: threshold.trim() ? Number(threshold) : NaN, createdAt: new Date().toISOString(), firedAt: null, firedValue: null, firedBar: null });
    if (!parsed.success) { setMessage("Enter an RSI threshold from 0 to 100."); return; }
    if (!onUpdate({ ...workspace, indicatorAlerts: [parsed.data, ...workspace.indicatorAlerts] })) { setMessage("RSI alert could not be saved."); return; }
    setMessage("RSI alert armed. It may trigger at the next check if the completed-bar value already meets the condition. Check storage status for persistence.");
  };
  return <section className="tnp-panel"><span className="tnp-eyebrow">IN-SESSION INDICATOR MONITORING</span><h2>Crypto RSI alerts</h2>
    <p>One-shot RSI 14 thresholds use up to 100 completed candles, not the current forming candle. {demo ? "Historical demo candles are time-shifted and not live. " : "Candles come from Binance public history. "}A condition already met can trigger on the next check; this is not a crossing alert. Checks start at least five seconds apart and no more than once per minute for a pair/timeframe in this app session. A check stops waiting after about 15 seconds; browser timers can run late. Other pairs may then be checked, subject to a limit of two outstanding provider requests. More alerts, slow requests or provider limits can delay checks.</p>
    <p>Checks run only while this tab is open and visible; they pause when hidden, closed, reported offline or suspended. The browser’s online status does not guarantee provider connectivity. No push, email or guaranteed delivery. Timed-out requests are not cancelled. Late results are ignored; the same pair/timeframe is not requested again until its earlier request settles. If both request slots remain stuck, checks cannot continue. These limits are per adapter in this tab, not across reloads, other tabs or other features. Stale or invalid history is rejected. Alerts can fire after returning if the condition is already met. This is not investment advice.</p>
    <div className="tnp-inline-actions"><label>RSI instrument<select value={asset} onChange={(e) => setAsset(e.target.value)}>{ASSET_CATALOG.filter((a) => a.market === "crypto").map((a) => <option key={a.id} value={a.id}>{a.id.replace("USD", "/USDT")}</option>)}</select></label><label>RSI timeframe<select value={timeframe} onChange={(e) => setTimeframe(e.target.value as IndicatorAlert["timeframe"])}>{["15m", "1h", "4h", "1d"].map((t) => <option key={t}>{t}</option>)}</select></label><label>RSI condition<select value={direction} onChange={(e) => setDirection(e.target.value as "above" | "below")}><option value="above">At or above</option><option value="below">At or below</option></select></label><label>RSI threshold<input type="number" min="0" max="100" step="any" value={threshold} onChange={(e) => setThreshold(e.target.value)} /></label><button onClick={add}>Add RSI alert</button></div>
    {message && <p role="status">{message}</p>}
    {workspace.indicatorAlerts.length > 0 && <section className="tnp-alert-overview tnp-rsi-overview" aria-labelledby="rsi-overview-title"><div><span className="tnp-eyebrow">MONITORING OVERVIEW</span><h3 id="rsi-overview-title">RSI alert status</h3><p>Local, one-shot alerts; a check is not a guarantee of delivery.</p></div><dl><div><dt>Armed</dt><dd>{workspace.indicatorAlerts.filter((a) => !a.firedAt).length}</dd></div><div><dt>Triggered</dt><dd>{workspace.indicatorAlerts.filter((a) => !!a.firedAt).length}</dd></div><div><dt>Awaiting check</dt><dd>{workspace.indicatorAlerts.filter((a) => !a.firedAt && (!indicatorStatusForAlert(statuses, a) || indicatorStatusForAlert(statuses, a)?.pending || indicatorStatusForAlert(statuses, a)?.waiting)).length}</dd></div><div><dt>Reading stale now</dt><dd>{workspace.indicatorAlerts.filter(stale).length}</dd></div><div><dt>Needs attention</dt><dd>{workspace.indicatorAlerts.filter((a) => !a.firedAt && (indicatorStatusForAlert(statuses, a)?.error || indicatorStatusForAlert(statuses, a)?.waiting)).length}</dd></div></dl><p>Awaiting includes checks in progress or waiting for a request. Needs attention includes waiting and failed checks, and can overlap with awaiting. Stale means another completed candle is expected. Counts do not guarantee feed health or delivery.</p></section>}
    {workspace.indicatorAlerts.length ? <ul className="tnp-indicator-list">{workspace.indicatorAlerts.map((a) => { const status = indicatorStatusForAlert(statuses, a); return <li key={a.id}><div><strong>{a.asset.replace("USD", "/USDT")} · {a.timeframe}</strong><p>RSI at or {a.direction} {a.threshold}</p><p>{a.firedAt ? `Triggered ${new Date(a.firedAt).toLocaleString()} · RSI ${a.firedValue?.toFixed(2)} · bar opened ${new Date(a.firedBar! * 1000).toISOString()}${demo ? " (shifted)" : ""}` : status?.pending ? "Armed · check in progress; waiting for the provider" : status?.waiting ? `Armed · ${status.waiting}` : status?.error ? `Armed · check failed ${new Date(status.checkedAt).toLocaleTimeString()}: ${status.error}` : status?.value != null ? `Armed${stale(a) ? " · reading stale now" : ""} · last checked ${new Date(status.checkedAt).toLocaleTimeString()} · RSI ${status.value.toFixed(2)} · bar opened ${new Date(status.bar! * 1000).toISOString()}${demo ? " (shifted)" : ""}` : "Armed · awaiting check"}</p></div><button aria-label={`Delete RSI alert ${a.asset} ${a.timeframe} ${a.direction} ${a.threshold}`} onClick={() => { if (!onUpdate({ ...workspace, indicatorAlerts: workspace.indicatorAlerts.filter((v) => v.id !== a.id) })) setMessage("RSI alert could not be deleted."); }}>Delete</button></li>; })}</ul> : <div className="tnp-empty">No RSI alerts saved yet.</div>}
  </section>;
}
