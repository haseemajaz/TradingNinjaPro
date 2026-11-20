import { NinjaBacktestConcentration } from "./NinjaBacktestConcentration.tsx";
import type { BacktestTrade } from "./ninja-backtest.ts";
import { backtestOutcomes } from "./ninja-backtest-outcomes.ts";

const money = (value: number) => `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(value) > 0 && Math.abs(value) < 0.01 ? 6 : 2 })} USDT`;
const closes = (n: number) => `${n} ${n === 1 ? "close" : "closes"}`;

export function NinjaBacktestOutcomes({ trades }: { trades: BacktestTrade[] }) {
  if (!trades.length) return null;
  const outcome = backtestOutcomes(trades);
  return <section className="tnp-outcomes" aria-labelledby="outcomes-title">
    <div className="tnp-outcomes-heading"><div><span className="tnp-eyebrow">OUTCOME DISTRIBUTION</span><h4 id="outcomes-title" tabIndex={-1}>Beyond the average</h4><p>Compare the middle result with winning and losing closes. All values are simulated net P&amp;L after modeled fees and slippage.</p></div><span className="tnp-outcomes-count">{closes(trades.length)} reviewed</span></div>
    <dl className="tnp-outcomes-grid">
      <div><dt>Median net / close</dt><dd>{money(outcome.median!)}</dd><small>Middle result; for an even count, mean of the two middle results</small></div>
      <div><dt>Average winning close</dt><dd>{outcome.averageWin == null ? "—" : money(outcome.averageWin)}</dd><small>{outcome.wins ? `Mean of ${closes(outcome.wins)} above zero` : "No winning closes"}</small></div>
      <div><dt>Average losing close</dt><dd>{outcome.averageLoss == null ? "—" : money(outcome.averageLoss)}</dd><small>{outcome.losses ? `Mean of ${closes(outcome.losses)} below zero` : "No losing closes"}</small></div>
    </dl>
    <div className="tnp-outcomes-runs"><div><span>Longest winning streak</span><strong>{closes(outcome.longestWinRun)}</strong></div><div><span>Longest losing streak</span><strong>{closes(outcome.longestLossRun)}</strong></div></div>
    <NinjaBacktestConcentration trades={trades} />
    <p className="tnp-outcomes-note">Streaks follow close order; a flat close ends either streak. Classification and calculations use unrounded values, which can differ from rounded labels. Includes forced end-of-data closes. These are descriptive, not a prediction or an estimate of future performance.</p>
  </section>;
}
