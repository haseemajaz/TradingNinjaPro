import { useState } from "react";
import { alertPrice } from "./ninja-alerts.ts";
import { uid } from "./lib/uid.ts";
import { ASSET_CATALOG, PriceAlertSchema, type PriceAlert, type Workspace } from "./ninja-workspace.ts";

type AlertFilter = "all" | "armed" | "triggered";
export function NinjaAlerts({ workspace, onUpdate, demo }: { workspace: Workspace; onUpdate: (w: Workspace) => boolean; demo: boolean }) {
  const [asset, setAsset] = useState("BTCUSD");
  const [direction, setDirection] = useState<"above" | "below">("above");
  const [price, setPrice] = useState("");
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState<AlertFilter>("all");
  const armed = workspace.alerts.filter((a) => a.firedAt === null).length;
  const triggered = workspace.alerts.length - armed;
  const shown = workspace.alerts.filter((a) => filter === "all" || (filter === "armed" ? a.firedAt === null : a.firedAt !== null));
  const add = () => {
    if (workspace.alerts.length >= 100) { setMessage("Up to 100 alerts can be saved. Delete old alerts first."); return; }
    const parsed = PriceAlertSchema.safeParse({ id: uid(), asset, direction, threshold: price.trim() ? Number(price) : NaN, createdAt: new Date().toISOString(), firedAt: null, firedPrice: null });
    if (!parsed.success) { setMessage("Enter a positive price up to 1 trillion."); return; }
    if (!onUpdate({ ...workspace, alerts: [parsed.data, ...workspace.alerts] })) { setMessage("Alert could not be saved."); return; }
    setPrice(""); setFilter("all"); setMessage("Alert armed. It may trigger on the next fresh quote if the condition is already met. Check storage status for persistence.");
  };
  const rearm = (alert: PriceAlert) => {
    if (!window.confirm("Re-arm this alert? Its previous trigger time and price will be removed. It may trigger immediately on the next fresh quote if the condition is already met.")) return;
    if (!onUpdate({ ...workspace, alerts: workspace.alerts.map((a) => a.id === alert.id ? { ...a, firedAt: null, firedPrice: null } : a) })) { setMessage("Alert could not be re-armed; the previous trigger was kept."); return; }
    setFilter("all"); setMessage("Alert re-armed. The previous trigger was cleared; it may trigger again on the next fresh quote.");
  };
  const remove = (alert: PriceAlert) => {
    if (!onUpdate({ ...workspace, alerts: workspace.alerts.filter((a) => a.id !== alert.id) })) { setMessage("Alert could not be deleted."); return; }
    setMessage("Alert deleted.");
  };
  return <section className="tnp-panel" aria-labelledby="price-alert-heading">
    <span className="tnp-eyebrow">IN-SESSION MONITORING</span><h2 id="price-alert-heading" tabIndex={-1}>Crypto price alerts</h2>
    <p>{demo ? "Historical demo quotes are simulated and not live. " : "Live-data mode uses Binance USDT quotes. "}One-shot alerts use the fresh bid/ask midpoint while this app is open and receiving ticks, including on other workspace screens in this tab. They can trigger immediately if already beyond the level. Nothing runs while the app is closed, suspended or disconnected; a gap can trigger an alert on reconnection. No email, background or push delivery.</p>
    <div className="tnp-inline-actions"><label>Instrument<select value={asset} onChange={(e) => setAsset(e.target.value)}>{ASSET_CATALOG.filter((a) => a.market === "crypto").map((a) => <option key={a.id} value={a.id}>{a.id.replace("USD", "/USDT")}</option>)}</select></label><label>Condition<select value={direction} onChange={(e) => setDirection(e.target.value as "above" | "below")}><option value="above">At or above</option><option value="below">At or below</option></select></label><label>Midpoint price (USDT)<input type="number" min="0" max="1000000000000" step="any" value={price} onChange={(e) => setPrice(e.target.value)} /></label><button onClick={add}>Add alert</button></div>
    {message && <p role="status">{message}</p>}
    {workspace.alerts.length > 0 ? <>
      <div className="tnp-price-overview" aria-label="Price alert overview">
        <div><span>Saved</span><strong>{workspace.alerts.length} / 100</strong></div><div><span>Armed</span><strong>{armed}</strong></div><div><span>Triggered</span><strong>{triggered}</strong></div>
      </div>
      <div className="tnp-price-filter"><label>Show alerts<select value={filter} onChange={(e) => setFilter(e.target.value as AlertFilter)}><option value="all">All alerts</option><option value="armed">Armed</option><option value="triggered">Triggered</option></select></label><span>{shown.length} shown</span></div>
      {shown.length ? <ul className="tnp-price-list">{shown.map((a) => {
        const label = `${a.asset.replace("USD", "/USDT")} at or ${a.direction} ${alertPrice(a.threshold)} USDT`;
        return <li key={a.id}><div className="tnp-price-detail"><div className="tnp-price-title"><strong>{a.asset.replace("USD", "/USDT")}</strong><span className="tnp-price-state">{a.firedAt ? "Triggered" : "Armed"}</span></div><p>Midpoint at or {a.direction} <strong>{alertPrice(a.threshold)} USDT</strong></p><p>{a.firedAt ? <>Observed {new Date(a.firedAt).toLocaleString()} · midpoint {alertPrice(a.firedPrice!)} USDT</> : "Waiting for a fresh matching tick in this tab"}</p></div><div className="tnp-price-actions">{a.firedAt && <button aria-label={`Re-arm alert ${label}`} onClick={() => rearm(a)}>Re-arm</button>}<button aria-label={`Delete alert ${label}`} onClick={() => remove(a)}>Delete</button></div></li>;
      })}</ul> : <p className="tnp-empty">No alerts match this filter.</p>}
      <p className="tnp-price-note">Prices use the stored numeric value (scientific notation when needed). Observed time is this device’s clock, not an exchange timestamp. Re-arming clears the previous trigger and does not require a new crossing. Armed counts do not confirm a working feed or delivery.</p>
    </> : <div className="tnp-empty">No saved price alerts yet.</div>}
  </section>;
}
