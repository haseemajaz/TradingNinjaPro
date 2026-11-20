import { useState } from "react";
import { compareIntrabarOrder, countInteriorAmbiguities } from "./ninja-backtest-order.ts";
import type { SensitivitySnapshot } from "./ninja-backtest-sensitivity.ts";
import type { BacktestTrade, summarizeBacktest } from "./ninja-backtest.ts";

type Summary = ReturnType<typeof summarizeBacktest>;
const money = (n: number) => `${n.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: Math.abs(n) > 0 && Math.abs(n) < 0.01 ? 6 : 2})} USDT`;
const rate = (n: number | null) => n == null ? "—" : `${(n * 100).toFixed(1)}%`;

export function NinjaBacktestOrder({snapshot, baseline, baselineTrades}: {snapshot: SensitivitySnapshot; baseline: Summary; baselineTrades: BacktestTrade[]}) {
  const [comparison, setComparison] = useState<ReturnType<typeof compareIntrabarOrder> | null>(null);
  const [error, setError] = useState("");
  function compare() { try {setError(""); setComparison(compareIntrabarOrder(snapshot));} catch (e) {setComparison(null); setError(e instanceof Error ? e.message : "Comparison unavailable.");} }
  return <section className="tnp-sensitivity tnp-order-review" aria-labelledby="order-review-title">
    <span className="tnp-eyebrow">EXECUTION UNCERTAINTY</span>
    <h4 id="order-review-title" tabIndex={-1}>What if the target came first?</h4>
    <p>When a bar reaches both stop and target, its OHLC data does not always reveal which came first. Compare the original stop-first model with an alternative replay on the same sample.</p>
    <button onClick={compare}>{comparison ? "Recalculate ordering comparison" : "Compare exit ordering"}</button>
    {error && <p role="status">{error}</p>}
    {comparison && <div className="tnp-sensitivity-results" aria-live="polite">
      <div className="tnp-order-key"><strong>One rule changed</strong><p>The alternative chooses the target only when both levels are touched and the bar opens strictly between them. All other cases retain the original stop-first and gap rules.</p></div>
      <dl className="tnp-sensitivity-grid">{[
        ["Net P&L", money(baseline.netPnl), money(comparison.summary.netPnl)],
        ["Simulated closes", String(baseline.simulatedCloses), String(comparison.summary.simulatedCloses)],
        ["Win rate", rate(baseline.winRate), rate(comparison.summary.winRate)],
        ["Realised drawdown", money(baseline.maximumRealisedDrawdown), money(comparison.summary.maximumRealisedDrawdown)],
      ].map(([label, original, alternative]) => <div key={label}><dt>{label}</dt><dd><span>Stop-first <strong>{original}</strong></span><span>Target-first case <strong>{alternative}</strong></span></dd></div>)}</dl>
      <p className="tnp-order-count">Interior-open, both-level exits: <strong>{countInteriorAmbiguities(baselineTrades, snapshot)}</strong></p>
      {countInteriorAmbiguities(baselineTrades, snapshot) === 0 && <p className="tnp-sensitivity-note">No exits met this alternative rule, so the two results match. That does not establish that the original fills were accurate.</p>}
      <p className="tnp-sensitivity-note">The whole model is rerun. Here both exits occur on the same bar, so entry and exit bars and the trade count stay the same; exit prices, fees and P&L can differ. Open exactly on or outside a level keeps the original rule; entry-bar slippage can also affect levels. This is not a best/worst bound or proof of what happened. Neither replay reconstructs intrabar prices, liquidity, spread or market impact; drawdown is realised-only. Results are historical, not a forecast or advice. The original JSON and CSV do not include this comparison.</p>
    </div>}
  </section>;
}
