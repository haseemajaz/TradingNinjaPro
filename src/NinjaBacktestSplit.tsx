import { useState } from "react";
import { chronologicalSplit, chronologicalSplitReport } from "./ninja-backtest-split.ts";
import { downloadText } from "./ninja-workspace.ts";
import type { SensitivitySnapshot } from "./ninja-backtest-sensitivity.ts";

const money = (value: number | null) => value == null ? "—" : `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(value) > 0 && Math.abs(value) < 0.01 ? 6 : 2 })} USDT`;
const time = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ");

export function NinjaBacktestSplit({ snapshot, context }: { snapshot: SensitivitySnapshot; context: { dataMode: string; runAt: string; staleAtRun: boolean } }) {
  const demo = context.dataMode === "historical-demo-shifted";
  const [split, setSplit] = useState<ReturnType<typeof chronologicalSplit> | null>(null);
  const [error, setError] = useState("");
  const compare = () => {
    try { setError(""); setSplit(chronologicalSplit(snapshot)); }
    catch (e) { setSplit(null); setError(e instanceof Error ? e.message : "Split review unavailable."); }
  };
  return <section className="tnp-split-review" aria-labelledby="split-review-title">
    <span className="tnp-eyebrow">PERIOD CHECK</span><h4 id="split-review-title" tabIndex={-1}>Compare earlier and recent periods</h4>
    <p>Run the same rules and costs separately on the first 75% and last 25% of the captured completed bars. This uses the full captured sample, regardless of the evaluation window selected above. No new market data is requested.</p>
    <button onClick={compare}>{split ? "Recalculate period review" : "Compare periods"}</button>
    {error && <p role="status">{error}</p>}
    {split && <div className="tnp-split-results" aria-live="polite">
      <div className="tnp-split-cards">{([
        ["Earlier period", split.early], ["Recent period", split.recent],
      ] as const).map(([label, period]) => <section className="tnp-split-card" key={label} aria-label={label}>
        <div className="tnp-split-card-header"><h5>{label}</h5><span>{period.count} bars</span></div>
        <p>Bar opens: {time(period.first)} to {time(period.last)} UTC{demo ? " · shifted demo dates" : ""}</p>
        <dl><div><dt>Net P&amp;L</dt><dd>{money(period.summary.netPnl)}</dd></div><div><dt>Simulated closes</dt><dd>{period.summary.simulatedCloses}</dd></div><div><dt>Average net / close</dt><dd>{money(period.summary.averageNetPnl)}</dd></div><div><dt>Win rate</dt><dd>{period.summary.winRate == null ? "—" : `${(period.summary.winRate * 100).toFixed(1)}%`}</dd></div><div><dt>Realised drawdown</dt><dd>{money(period.summary.maximumRealisedDrawdown)}</dd></div><div><dt>Forced end closes</dt><dd>{period.trades.filter((trade) => trade.reason === "end").length}</dd></div></dl>
        {period.summary.simulatedCloses < 30 && <p className="tnp-split-warning">Small sample: fewer than 30 closes; results can be highly unstable.</p>}
      </section>)}</div>
      <p>The earlier run ends at the split and closes any open position on its final bar. The recent run uses earlier bars only to warm indicators, starts flat and accepts signals from its first bar; entries occur on the following bar. The period lengths differ, so total P&amp;L is not directly comparable without considering exposure and length. Forced closes and the flat reset can change trade sequences; the two totals need not add up to the full-sample result.</p>
      <p>Both periods use the original fee, slippage and quantity assumptions, not the higher-cost scenario. Win rate includes flat closes; drawdown is realised-only. This is not automatically independent out-of-sample or walk-forward testing: choosing or tuning after seeing either period introduces bias. Historical simulation is not a forecast or advice. The original results JSON, trade CSV and cost-comparison report do not include these split results.</p>
      <div className="tnp-split-export"><div><strong>Save this period comparison</strong><p>Download both runs, their boundaries, assumptions and the captured completed candles. The file includes the plan name, rules and market data, but not notes or checklist. It is not an account backup or importable file; keep it private and check data-use rights before sharing.</p></div><button onClick={() => downloadText("tradingninjapro-period-comparison.json", JSON.stringify(chronologicalSplitReport(snapshot, split, context), null, 2))}>Download period comparison (JSON)</button></div>
    </div>}
  </section>;
}
