import { inspectBacktestSample } from "./ninja-backtest-sample.ts";
import type { SensitivitySnapshot } from "./ninja-backtest-sensitivity.ts";

const time = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
const percent = (value: number) => value !== 0 && Math.abs(value) < 0.005 ? `<0.01% ${value < 0 ? "down" : "up"}` : `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
const rangePercent = (value: number) => value > 0 && value < 0.005 ? "<0.01%" : `${value.toFixed(2)}%`;

export function NinjaBacktestSample({ snapshot, demo }: { snapshot: SensitivitySnapshot; demo: boolean }) {
  const s = inspectBacktestSample(snapshot.bars);
  return <section className="tnp-sample-review" aria-labelledby="sample-review-title">
    <div className="tnp-sample-heading"><div><span className="tnp-eyebrow">DATA CONTEXT</span><h4 id="sample-review-title" tabIndex={-1}>Inspect the captured sample</h4><p>Completed candles used for this run · {s.bars.toLocaleString()} bars{demo ? " · shifted demo dates" : ""}</p></div><span className="tnp-sample-label">Descriptive checks</span></div>
    <dl className="tnp-sample-grid">
      <div><dt>Largest open jump</dt><dd>{s.unmeasurableJumps ? "Unavailable" : s.largestJump ? percent(s.largestJump.percent) : "—"}</dd><small>{s.unmeasurableJumps ? "At least one jump could not be calculated" : s.largestJump ? `Bar opened ${time(s.largestJump.time)}` : "No previous close in sample"}</small></div>
      <div><dt>Open jumps ≥ 1%</dt><dd>{s.largeJumps.toLocaleString()} / {s.comparisons.toLocaleString()}</dd><small>{s.unmeasurableJumps ? `${s.unmeasurableJumps} comparisons unavailable` : "Absolute jump; unrounded values"}</small></div>
      <div><dt>Widest bar range</dt><dd>{s.unmeasurableRanges ? "Unavailable" : s.largestRange ? rangePercent(s.largestRange.percent) : "—"}</dd><small>{s.unmeasurableRanges ? "At least one range could not be calculated" : s.largestRange ? `Bar opened ${time(s.largestRange.time)}` : "No bars"}</small></div>
      <div><dt>Volume coverage</dt><dd>{s.missingVolume.toLocaleString()} missing · {s.zeroVolume.toLocaleString()} zero</dd><small>Counts across all captured bars</small></div>
    </dl>
    <details><summary>How to interpret these checks</summary><p>The open jump is (current open − previous close) / previous close; the first bar has no comparison. The widest range is (high − low) / open. Largest values use unrounded figures; ties keep the first bar. The 1% threshold is a descriptive marker, not a quality verdict. Open jumps can be genuine price moves and are not missing time intervals.</p><p>All captured completed bars are included, including indicator warm-up bars when Recent 25% is selected. The provider response is separately rejected for invalid, unordered or missing time intervals before this review. Missing and zero volume are distinct in the received data, but an adapter may substitute zero for unavailable volume. These checks cannot verify accuracy, completeness outside the sample, intrabar order, liquidity or whether the feed is current. Times are bar opens, not fills. This review is not included in the existing downloads; the separate cost-comparison report contains the captured candles.</p></details>
  </section>;
}
