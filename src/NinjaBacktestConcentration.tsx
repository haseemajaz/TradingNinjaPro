import { backtestConcentration } from "./ninja-backtest-concentration.ts";
import type { BacktestTrade } from "./ninja-backtest.ts";

const money = (value: number) => value !== 0 && Math.abs(value) < 0.0000005 ? `<0.000001 USDT ${value < 0 ? "loss" : "gain"}` : `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(value) > 0 && Math.abs(value) < 0.01 ? 6 : 2 })} USDT`;

export function NinjaBacktestConcentration({ trades }: { trades: BacktestTrade[] }) {
  const result = backtestConcentration(trades);
  return <section className="tnp-concentration" aria-labelledby="concentration-title">
    <div className="tnp-concentration-head"><div><span className="tnp-eyebrow">CONCENTRATION CHECK</span><h5 id="concentration-title">How much depends on a few wins?</h5><p>Review the contribution of the largest positive simulated closes to this particular result.</p></div><span className="tnp-concentration-tag">Descriptive only</span></div>
    {!result ? <p role="status">Concentration is unavailable because the outcomes could not be calculated safely.</p> : !result.largest ? <p className="tnp-concentration-empty">No winning closes in this sample. Win concentration and net without the largest winner are unavailable.</p> : <>
      <dl className="tnp-concentration-grid"><div><dt>Largest winning close</dt><dd>{money(result.largest.pnl)}</dd><small>Close {result.largest.closeNumber} · after modeled costs</small></div><div><dt>Top {Math.min(3, result.wins)} of {result.wins} {result.wins === 1 ? "winner" : "winners"}</dt><dd>{(result.topThreeShare! * 100).toFixed(1)}%</dd><small>Share of total positive net outcomes</small></div><div><dt>Net without largest win</dt><dd>{money(result.netWithoutLargest!)}</dd><small>Sum of all other simulated closes</small></div></dl>
      <p className="tnp-concentration-note">The share compares up to three positive net closes with the sum of all positive net closes; it excludes losses from the denominator. With three or fewer wins it is always 100%. Ties select the earliest largest win. Calculations use unrounded values, include forced end-of-data closes and cover all trades regardless of the ledger filter.</p>
      <p className="tnp-concentration-note">Removing a close here is arithmetic only: the strategy is not rerun, and later entries do not change. It is not evidence that the strategy would have taken the remaining trades, a forecast or a risk guarantee. These derived figures are not in the existing downloads.</p>
    </>}
  </section>;
}
