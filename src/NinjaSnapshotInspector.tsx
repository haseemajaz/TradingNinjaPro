import type { TechnicalSnapshot } from "./ninja-technical-snapshot.ts";

type SnapshotRow = { id: string; analysis?: TechnicalSnapshot; error?: string };
import { snapshotNumber, snapshotPrice, snapshotRaw } from "./ninja-snapshot-format.ts";
const signedPercent = (value: number | null) => value == null ? "Unavailable" : `${snapshotNumber(value, 2, true)}%`;
export function NinjaSnapshotInspector({ rows, selected, onSelect, timeframe, demo, staleNow, changed }: { rows: SnapshotRow[]; selected: string; onSelect: (id: string) => void; timeframe: string; demo: boolean; staleNow: boolean; changed: boolean }) {
  const options = rows.filter((r) => r.analysis); const item = options.find((r) => r.id === selected) ?? options[0];
  if (!item?.analysis) return null;
  const a = item.analysis;
  return <section id="snapshot-detail" className="tnp-inspector" aria-labelledby="snapshot-inspector-title">
    <div className="tnp-inspector-header"><div><span className="tnp-eyebrow">INSPECT ONE PAIR</span><h3 id="snapshot-inspector-title">Research detail</h3><p>Completed-bar context · {timeframe} · {demo ? "historical demo, shifted dates" : "Binance spot history"}</p></div><label>Inspect pair<select value={item.id} onChange={(e) => onSelect(e.target.value)}>{options.map((r) => <option value={r.id} key={r.id}>{r.id.replace("USD", "/USDT")}</option>)}</select></label></div>
    {(staleNow || changed) && <p className="tnp-inspector-warning" role="status">{staleNow ? "This pair’s snapshot is stale now; scan again for newer data. " : ""}{changed ? "Timeframe changed; these values still use the previous scan timeframe." : ""}</p>}
    <dl className="tnp-inspector-grid">
      <div><dt>Close vs SMA 20</dt><dd>{signedPercent(a.priceVsSma20Percent)}</dd><small>(close − SMA 20) / SMA 20 · completed bars</small></div>
      <div><dt>Position in 20-bar range</dt><dd>{a.rangePositionPercent == null ? "Unavailable" : `${snapshotNumber(a.rangePositionPercent, 1)}%`}</dd><small>0% at the low · 100% at the high</small></div>
      <div><dt>Relative volume</dt><dd>{a.relativeVolume == null ? "Unavailable" : `${snapshotNumber(a.relativeVolume, 2)}×`}</dd><small>Latest volume / mean of previous 20 bars</small></div>
      <div><dt>20-bar return</dt><dd>{signedPercent(a.return20Percent)}</dd><small>Close vs close 20 bars earlier</small></div>
      <div><dt>20-bar log volatility</dt><dd>{a.logReturnVolatility20Percent == null ? "Unavailable" : `${snapshotNumber(a.logReturnVolatility20Percent, 2)}%`}</dd><small>Population deviation per bar · not annualized</small></div>
      <div><dt>Bollinger upper · 20, 2σ</dt><dd>{snapshotPrice(a.bollingerUpper)}</dd><small>USDT · population standard deviation</small></div>
      <div><dt>Bollinger lower · 20, 2σ</dt><dd>{snapshotPrice(a.bollingerLower)}</dd><small>USDT · same 20 closes</small></div>
      <div><dt>Bollinger %B</dt><dd>{a.bollingerPercentB == null ? "Unavailable" : snapshotNumber(a.bollingerPercentB, 2)}</dd><small>(close − lower) / (upper − lower); may be outside 0–1</small></div>
    </dl>
    <details className="tnp-history-check">
      <summary>Check sensitivity to history length</summary>
      <div className="tnp-history-body">
        <span className="tnp-eyebrow">INITIALIZATION CHECK</span>
        <h4>Same end bar, shorter history</h4>
        <p>Compare the displayed indicators using {a.bars} completed bars with a recalculation using only the latest 50. Both end on the same bar; the shorter calculation starts its own indicator seeds.</p>
        {a.historySensitivity ? <dl className="tnp-history-grid">
          <div><dt>EMA 50 difference</dt><dd>{a.historySensitivity.emaDifferencePercent == null ? "Unavailable" : `${snapshotNumber(a.historySensitivity.emaDifferencePercent, 3, true)}%`}</dd><small>(short − displayed) / displayed EMA</small></div>
          <div><dt>RSI 14 difference</dt><dd>{a.historySensitivity.rsiDifferencePoints == null ? "Unavailable" : `${snapshotNumber(a.historySensitivity.rsiDifferencePoints, 3, true)} points`}</dd><small>Short RSI minus displayed RSI</small></div>
        </dl> : <p className="tnp-history-unavailable">Unavailable: more than 50 completed bars are needed to compare two different history lengths.</p>}
        <p className="tnp-history-note">This checks one alternative initialization, not accuracy, convergence or a trading signal. Values use unrounded numbers; tiny differences may be shown in scientific notation. Results can differ from other chart providers or longer histories. The snapshot and its filters are unchanged.</p>
      </div>
    </details>
    <details className="tnp-snapshot-precision"><summary>View underlying numeric values</summary>
      <p>These are the stored JavaScript numbers for this snapshot, before display rounding. RSI filters and sorting use these underlying values, so a rounded label can appear equal to a threshold while the underlying value is above or below it. Floating-point values are not exact decimal accounting or proof of market accuracy.</p>
      <dl>
        {([ ["Close (USDT)", a.close], ["RSI 14", a.rsi], ["SMA 20 (USDT)", a.sma20], ["EMA 50 (USDT)", a.ema50], ["ATR 14 (USDT)", a.atr14], ["ATR / close (%)", a.atrPercent], ["MACD histogram (USDT)", a.macdHistogram], ["20-bar low (USDT)", a.low20], ["20-bar high (USDT)", a.high20], ["1-bar change (%)", a.changePercent], ["Close vs SMA 20 (%)", a.priceVsSma20Percent], ["Range position (%)", a.rangePositionPercent], ["Relative volume (×)", a.relativeVolume], ["20-bar return (%)", a.return20Percent], ["20-bar log volatility (%)", a.logReturnVolatility20Percent], ["Bollinger upper (USDT)", a.bollingerUpper], ["Bollinger lower (USDT)", a.bollingerLower], ["Bollinger %B", a.bollingerPercentB] ] as [string, number | null][]).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{snapshotRaw(value)}</dd></div>)}
      </dl>
      <p>Not exchange tick precision. Raw values may reflect rounding in binary arithmetic; unavailable ratios have no numeric value. The JSON export already includes these numbers for all pairs, irrespective of the current filter.</p>
    </details>
    <p className="tnp-inspector-foot">Return and volatility use 21 completed closes. Volatility is the population standard deviation of 20 consecutive log returns, expressed as a percentage per bar; it is not annualized or a forecast. The range includes the latest completed bar. Range position and Bollinger %B are unavailable when their respective ranges have zero width; relative volume is unavailable if volume is missing or the prior mean is zero. Volume is exchange-specific, not the whole market. Descriptive measures only; not a signal, advice or prediction.</p>
  </section>;
}
