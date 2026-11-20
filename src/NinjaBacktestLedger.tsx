import { useState } from "react";
import type { StrategyPlan } from "./ninja-workspace.ts";
import { summariseBarSpans, tradeBarSpan } from "./ninja-backtest-span.ts";
import type { BacktestTrade } from "./ninja-backtest.ts";
import { backtestTradesCsv, breakdownByExit, executionDiagnostics, EXIT_LABELS, type ExitReason } from "./ninja-backtest-ledger.ts";
import { downloadText } from "./ninja-workspace.ts";

const money = (value: number) => `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(value) > 0 && Math.abs(value) < 0.01 ? 6 : 2 })} USDT`;
const time = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ");

export function NinjaBacktestLedger({ trades, demo, timeframe }: { trades: BacktestTrade[]; demo: boolean; timeframe: StrategyPlan["timeframe"] }) {
  const [filter, setFilter] = useState<"all" | ExitReason>("all");
  const visible = filter === "all" ? trades : trades.filter((trade) => trade.reason === filter);
  const groups = breakdownByExit(trades);
  const diagnostics = executionDiagnostics(trades);
  const span = summariseBarSpans(trades, timeframe);
  return <div className="tnp-ledger">
    <div className="tnp-ledger-intro"><span className="tnp-eyebrow">TRADE REVIEW</span><h4>Exit breakdown</h4><p>Closed-trade net P&amp;L by simulated exit reason, after modeled fees and slippage. Target exits can be losses after costs; an exit reason is not a trading signal.</p></div>
    <dl className="tnp-ledger-breakdown">{groups.map((group) => <div key={group.reason}><dt>{EXIT_LABELS[group.reason]}</dt><dd>{group.count} {group.count === 1 ? "close" : "closes"}</dd><small>Net {money(group.netPnl)}</small></div>)}</dl>
    <section className="tnp-span-review" aria-labelledby="span-review-title">
      <div className="tnp-span-header"><div><span className="tnp-eyebrow">TRADE DURATION CONTEXT</span><h4 id="span-review-title">Entry-to-exit bar span</h4><p>Counts include both entry and exit bars at the {timeframe} timeframe. Entry and exit on the same bar count as one.</p></div><span className="tnp-span-badge">All simulated closes</span></div>
      {span ? <dl className="tnp-span-grid"><div><dt>Median span</dt><dd>{span.median.toLocaleString()} {span.median === 1 ? "bar" : "bars"}</dd><small>Middle of {span.total} {span.total === 1 ? "close" : "closes"}; even counts average the middle two</small></div><div><dt>Longest span</dt><dd>{span.longest.toLocaleString()} {span.longest === 1 ? "bar" : "bars"}</dd><small>Largest entry-to-exit bar count</small></div><div><dt>Same-bar closes</dt><dd>{span.sameBar} of {span.total}</dd><small>Entry and exit share a bar</small></div></dl> : <p role="status">Bar-span summary unavailable because a trade has invalid or mismatched bar times.</p>}
      <p className="tnp-span-note">Bar opens are not exact fill times, so span is not elapsed holding time. The exit bar is included even for an open-price stop, and forced end-of-data closes are included. This summary uses all closes regardless of the ledger filter; it is not a forecast.</p>
    </section>
    <section className="tnp-execution-review" aria-labelledby="execution-review-title">
      <span className="tnp-eyebrow">MODEL SENSITIVITY</span><h4 id="execution-review-title">Execution assumptions to review</h4>
      <p>These counts can overlap. They describe simulated exit candles, not actual trade paths or execution quality.</p>
      <dl className="tnp-execution-grid"><div><dt>Both stop and target touched</dt><dd>{diagnostics.bothLevelsTouched}</dd><small>The candle range reached both levels; the model assumes the stop first, even if the open is beyond the target. OHLC data cannot fully establish the intrabar path.</small></div><div><dt>Open beyond stop</dt><dd>{diagnostics.openBeyondStop}</dd><small>The stop exit uses the worse opening price before slippage. This can include entry bars where modeled entry slippage puts the stop beyond the open, not only market gaps.</small></div></dl>
      <p className="tnp-execution-foot">Zero counts do not establish accuracy. Spread, liquidity, market impact and other real-world costs are not modeled.</p>
    </section>
    <div className="tnp-ledger-heading"><div><h4 id="backtest-ledger-title" tabIndex={-1}>Simulated trade ledger</h4><p>Times are bar opens, not exact fill times{demo ? "; demo dates are shifted" : ""}. Values shown are rounded.</p></div></div>
    <div className="tnp-ledger-controls"><label>Exit reason<select value={filter} onChange={(e) => setFilter(e.target.value as "all" | ExitReason)}><option value="all">All closes</option><option value="stop">Stop</option><option value="target">Target</option><option value="end">End of data</option></select></label><button onClick={() => downloadText("tradingninjapro-backtest-trades.csv", backtestTradesCsv(trades), "text/csv;charset=utf-8")}>Download all trades (CSV)</button></div>
    <p className="tnp-ledger-count" role="status">Showing {visible.length} of {trades.length} simulated closes. CSV includes all trades, not run context; download JSON for instrument, data mode and assumptions.</p>
    {visible.length ? <div className="tnp-table-scroll tnp-backtest-table" tabIndex={0} aria-label="Simulated backtest trades"><table><thead><tr><th scope="col">Entry bar (UTC)</th><th scope="col">Exit bar (UTC)</th><th scope="col">Entry</th><th scope="col">Exit</th><th scope="col">Fees</th><th scope="col">Net P&amp;L</th><th scope="col">Bar span</th><th scope="col">Reason / assumptions</th></tr></thead><tbody>{visible.map((trade) => { const barSpan = tradeBarSpan(trade, timeframe); return <tr key={`${trade.entryTime}-${trade.exitTime}`}><td data-label="Entry bar (UTC)">{time(trade.entryTime)}</td><td data-label="Exit bar (UTC)">{time(trade.exitTime)}</td><td data-label="Entry">{trade.entry.toFixed(4)}</td><td data-label="Exit">{trade.exit.toFixed(4)}</td><td data-label="Fees">{money(trade.fees)}</td><td data-label="Net P&L">{money(trade.pnl)}</td><td data-label="Bar span">{barSpan == null ? "Unavailable" : `${barSpan} ${barSpan === 1 ? "bar" : "bars"}`}</td><td data-label="Reason / assumptions">{EXIT_LABELS[trade.reason]}{trade.bothLevelsTouched && <small>Both levels touched</small>}{trade.openBeyondStop && <small>Open beyond stop</small>}</td></tr>; })}</tbody></table></div> : <p className="tnp-ledger-empty" role="status">No simulated closes match this exit reason. Choose another filter.</p>}
  </div>;
}
