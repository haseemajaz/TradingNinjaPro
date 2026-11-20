import type { BacktestTrade } from "./ninja-backtest.ts";
import { realisedClosePath, realisedDrawdownEpisode, realisedPathGeometry } from "./ninja-backtest-path.ts";

const amount = (value: number) => `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(value) > 0 && Math.abs(value) < 0.01 ? 6 : 2 })} USDT`;

/** Describes simulated closes only; no market or account equity is inferred. */
export function NinjaBacktestPath({ trades }: { trades: BacktestTrade[] }) {
  if (!trades.length) return null;
  const { points, longestBelowPeakCloses } = realisedClosePath(trades);
  const { path, zeroY, high, low } = realisedPathGeometry(points);
  const episode = realisedDrawdownEpisode(points);
  const closeLabel = (index: number) => index === 0 ? "Before first close" : `Close ${index}`;
  return <section className="tnp-result-path" aria-labelledby="result-path-title">
    <div className="tnp-path-heading"><div><span className="tnp-eyebrow">CLOSE-BY-CLOSE REVIEW</span><h4 id="result-path-title" tabIndex={-1}>Simulated net P&amp;L path</h4><p>Starts at zero and adds each simulated close after modeled costs. The horizontal axis counts closes, not elapsed time; the dashed line marks zero.</p></div><div className="tnp-path-duration"><span>Longest run below peak</span><strong>{longestBelowPeakCloses} {longestBelowPeakCloses === 1 ? "close" : "closes"}</strong><small>Consecutive closes below the prior cumulative peak</small></div></div>
    <div className="tnp-path-chart"><div className="tnp-path-range"><span>High {amount(high)}</span><span>Low {amount(low)}</span></div>
      <svg viewBox="0 0 1000 120" preserveAspectRatio="none" role="img" aria-label={`Simulated cumulative net P&L starts at zero and ends at ${amount(points.at(-1)!)} after ${trades.length} closes. Highest ${amount(high)}, lowest ${amount(low)}. Close-by-close data follows.`}><line x1="0" x2="1000" y1={zeroY} y2={zeroY} className="tnp-path-zero" vectorEffect="non-scaling-stroke"/><path d={path} className="tnp-path-line" vectorEffect="non-scaling-stroke" /></svg>
      <div className="tnp-path-axis"><span>Before first close · 0 USDT</span><span>After {trades.length} {trades.length === 1 ? "close" : "closes"} · {amount(points.at(-1)!)}</span></div>
    </div>
    <div className="tnp-drawdown-episode" aria-labelledby="drawdown-episode-title">
      <div className="tnp-episode-intro"><span className="tnp-eyebrow">PEAK TO RECOVERY</span><h5 id="drawdown-episode-title">Largest realised drawdown</h5><p>{episode ? amount(episode.depth) : "No decline below a prior peak"}</p></div>
      {episode && <dl className="tnp-episode-stages"><div><dt>Peak</dt><dd>{closeLabel(episode.peakIndex)}</dd><small>{amount(points[episode.peakIndex]!)}</small></div><div><dt>Trough</dt><dd>{closeLabel(episode.troughIndex)}</dd><small>{amount(points[episode.troughIndex]!)}</small></div><div><dt>Recovery</dt><dd>{episode.recoveryIndex == null ? "Not recovered" : closeLabel(episode.recoveryIndex)}</dd><small>{episode.recoveryIndex == null ? "By the final close" : `${episode.recoveryIndex - episode.peakIndex} closes from peak`}</small></div></dl>}
      <p className="tnp-episode-note">First deepest decline on the close-by-close path. Repeated peaks use the latest close before the decline; recovery is the first later close at or above that peak. Comparisons use unrounded values, not elapsed time or intratrade prices.</p>
    </div>
    <p className="tnp-path-note">The path includes forced end-of-data closes. Below-peak runs include the initial zero baseline and any unfinished run at the end; an exact return to a peak ends a run. Counts use unrounded values, so displayed rounding can obscure a difference. This is not account balance, elapsed-time performance or intratrade drawdown.</p>
    <details><summary>View close-by-close cumulative values</summary><div className="tnp-table-scroll" tabIndex={0} aria-label="Simulated cumulative P and L by close"><table><thead><tr><th scope="col">Close number</th><th scope="col">Cumulative net P&amp;L</th></tr></thead><tbody>{points.map((value, index) => <tr key={index}><td>{index === 0 ? "Before first close" : index}</td><td>{amount(value)}</td></tr>)}</tbody></table></div><p>Displayed values are rounded. The JSON report contains the underlying trades, not this derived path.</p></details>
  </section>;
}
