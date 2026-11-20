import { useLayoutEffect, useRef, useState } from "react";
import { NinjaBacktestOrder } from "./NinjaBacktestOrder.tsx";
import { NinjaBacktestSample } from "./NinjaBacktestSample.tsx";
import { NinjaBacktestSplit } from "./NinjaBacktestSplit.tsx";
import { NinjaBacktestSensitivity } from "./NinjaBacktestSensitivity.tsx";
import type { SensitivitySnapshot } from "./ninja-backtest-sensitivity.ts";
import { executionDiagnostics } from "./ninja-backtest-ledger.ts";
import { NinjaBacktestOutcomes } from "./NinjaBacktestOutcomes.tsx";
import { NinjaBacktestPath } from "./NinjaBacktestPath.tsx";
import { NinjaBacktestLedger } from "./NinjaBacktestLedger.tsx";
import type { OpenChartsAdapter } from "./adapter/types.ts";
import { ASSET_CATALOG, CONDITION_LABELS, downloadText, type StrategyPlan } from "./ninja-workspace.ts";
import { runBacktest, selectCompletedBacktestCandles, summarizeBacktest, type BacktestTrade } from "./ninja-backtest.ts";

type BacktestWindow = "full" | "recent25";
type Result = { window: BacktestWindow; warmupBars: number; evaluationBars: number; evaluationStart: number; trades: BacktestTrade[]; bars: number; name: string; symbol: string; timeframe: StrategyPlan["timeframe"]; at: string; quantity: number; fee: number; slippage: number; firstBar: number; lastBar: number; side: string; stop: number; target: number; rules: string[]; staleAtRun: boolean; dataMode: string };
const money = (value: number) => `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(value) > 0 && Math.abs(value) < 0.01 ? 6 : 2 })} USDT`;

export function NinjaBacktest({ plans, adapter, demo }: { plans: StrategyPlan[]; adapter: OpenChartsAdapter; demo: boolean }) {
  const [id, setId] = useState(""); const [qty, setQty] = useState("0.01"); const [fee, setFee] = useState("0.1"); const [slippage, setSlippage] = useState("0.05");
  const [result, setResult] = useState<Result | null>(null);
  const [snapshot, setSnapshot] = useState<SensitivitySnapshot | null>(null);
  const runNumber = useRef(0);
  const [window, setWindow] = useState<BacktestWindow>("full");
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  const plan = plans.find((p) => p.id === id);
  const isCrypto = !!plan && ASSET_CATALOG.some((a) => a.id === plan.asset && a.market === "crypto");
  // Only fields consumed by or shown in the simulation invalidate its context.
  // Notes, checklist and risk percent do not affect this fixed-quantity model.
  const planKey = plan ? JSON.stringify([plan.id, plan.name, plan.asset, plan.timeframe, plan.side, plan.conditions, plan.stopPercent, plan.targetR]) : "";
  const requestVersion = useRef(0);
  const runButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const previousContext = useRef({ id, planKey, adapter, demo });
  useLayoutEffect(() => {
    const previous = previousContext.current;
    const changed = (previous.id === id && previous.planKey !== planKey) || previous.adapter !== adapter || previous.demo !== demo;
    previousContext.current = { id, planKey, adapter, demo };
    if (changed) {
      setBusy(false); setResult(null); setSnapshot(null);
      setMessage("The selected plan or data source changed. Run the backtest again.");
    }
    const version = requestVersion;
    return () => { version.current++; };
  }, [id, planKey, adapter, demo]);
  useLayoutEffect(() => {
    if (!busy && restoreFocus.current) { runButton.current?.focus(); restoreFocus.current = false; }
  }, [busy]);
  const cancel = () => {
    restoreFocus.current = true;
    requestVersion.current++;
    setBusy(false); setMessage("Stopped waiting. The provider request may still finish, but its result will be ignored. Running again sends another request.");
  };
  const run = async () => {
    if (!plan || !isCrypto) { setMessage("Choose a saved crypto strategy."); return; }
    const quantity = Number(qty), feePercent = Number(fee), slippagePercent = Number(slippage);
    if (![qty,fee,slippage].every((x) => x.trim()) || !Number.isFinite(quantity) || quantity <= 0 || quantity > 1000 || !Number.isFinite(feePercent) || feePercent < 0 || feePercent > 5 || !Number.isFinite(slippagePercent) || slippagePercent < 0 || slippagePercent > 5) { setMessage("Quantity must be 0–1000, above zero; fees and slippage must be 0–5% each."); return; }
    const planAtRun = { ...plan, conditions: [...plan.conditions], checked: [...plan.checked] };
    const request = ++requestVersion.current;
    setBusy(true); setMessage(""); setResult(null); setSnapshot(null);
    try {
      const data = await adapter.marketData.getCandles({ symbol: planAtRun.asset, timeframe: planAtRun.timeframe, limit: 1000 });
      if (request !== requestVersion.current) return;
      const seconds = { "15m":900, "1h":3600, "4h":14400, "1d":86400 }[planAtRun.timeframe];
      // The clock is read after an awaited, user-triggered request, not during render.
      // eslint-disable-next-line react-hooks/purity
      const now = Date.now();
      const bars = selectCompletedBacktestCandles(data, planAtRun.timeframe, now);
      const startSignalIndex = window === "recent25" ? Math.floor(bars.length * 0.75) : 0;
      const trades = runBacktest(bars, planAtRun, { quantity, feePercent, slippagePercent, startSignalIndex });
      const lastBar = bars.at(-1)!.time;
      setSnapshot({ id: ++runNumber.current, bars: bars.map((bar) => ({ ...bar })), plan: planAtRun, config: { quantity, feePercent, slippagePercent, startSignalIndex } });
      setResult({ window, warmupBars: startSignalIndex, evaluationBars: bars.length - startSignalIndex, evaluationStart: bars[startSignalIndex]!.time, trades, bars: bars.length, name: planAtRun.name, symbol: planAtRun.asset, timeframe: planAtRun.timeframe, at: new Date(now).toISOString(), quantity, fee: feePercent, slippage: slippagePercent, firstBar: bars[0]!.time, lastBar, side: planAtRun.side, stop: planAtRun.stopPercent, target: planAtRun.targetR, rules: planAtRun.conditions.map((c) => CONDITION_LABELS[c]), staleAtRun: now >= (lastBar + seconds * 2) * 1000, dataMode: demo ? "historical-demo-shifted" : "binance-public-history" });
    } catch (e) { if (request === requestVersion.current) setMessage(e instanceof Error ? e.message : "Backtest data unavailable."); }
    finally { if (request === requestVersion.current) setBusy(false); }
  };
  const metrics = result ? summarizeBacktest(result.trades) : null;
  return <section className="tnp-panel tnp-backtest" aria-labelledby="backtest-title"><span className="tnp-eyebrow">HISTORICAL RESEARCH</span><h2 id="backtest-title">Crypto strategy backtest</h2><p>Test saved crypto plans on up to 1,000 completed candles. Signals use all selected rules at bar close; entry is at the next bar’s open. One position at a time, fixed units, no margin, funding or borrowing costs. If stop and target are both hit in one candle, the stop is assumed first. Stops can gap; target fills receive no gap improvement. The paper account uses different, tick-based execution rules. Fees and slippage are assumptions, not exchange quotes. The full response, including the forming bar, is checked for invalid, future, unordered or gapped history before filtering; it is rejected rather than treating a missing bar as the next bar.</p><p>{demo ? "Historical demo data is time-shifted and is not live. Results are illustrative." : "Binance public historical candles; availability and rate limits apply."} No result is a prediction or investment advice. This test does not modify the practice account.</p>
    <div className="tnp-form-grid"><label>Saved crypto plan<select value={id} disabled={busy} onChange={(e) => { setId(e.target.value); setResult(null); setSnapshot(null); setMessage(""); }}><option value="">Choose plan</option>{plans.filter((p) => ASSET_CATALOG.some((a) => a.id === p.asset && a.market === "crypto")).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.asset.replace("USD","/USDT")} · {p.timeframe} · {p.side}</option>)}</select></label><label>Evaluation window<select value={window} disabled={busy} onChange={(e) => { setWindow(e.target.value as BacktestWindow); setResult(null); setSnapshot(null); setMessage(""); }}><option value="full">Full sample</option><option value="recent25">Recent 25% of bars</option></select></label><label>Fixed quantity (units)<input type="number" min="0.00000001" max="1000" step="any" disabled={busy} value={qty} onChange={(e) => { setQty(e.target.value); setResult(null); setSnapshot(null); setMessage(""); }} /></label><label>Fee per fill (%)<input type="number" min="0" max="5" step="0.01" disabled={busy} value={fee} onChange={(e) => { setFee(e.target.value); setResult(null); setSnapshot(null); setMessage(""); }} /></label><label>Adverse slippage per fill (%)<input type="number" min="0" max="5" step="0.01" disabled={busy} value={slippage} onChange={(e) => { setSlippage(e.target.value); setResult(null); setSnapshot(null); setMessage(""); }} /></label></div>{plan && isCrypto && <section className="tnp-plan-preview" aria-labelledby="backtest-plan-preview-title"><div className="tnp-plan-preview-heading"><div><span className="tnp-eyebrow">STRATEGY INPUT</span><h3 id="backtest-plan-preview-title">Review the selected plan</h3></div><span>Saved plan · {plan.name}</span></div><dl><div><dt>Market</dt><dd>{plan.asset.replace("USD", "/USDT")} · {plan.timeframe}</dd></div><div><dt>Direction</dt><dd>{plan.side === "long" ? "Long" : "Short"}</dd></div><div><dt>Stop distance</dt><dd>{plan.stopPercent}%</dd></div><div><dt>Target</dt><dd>{plan.targetR}R</dd></div></dl><div className="tnp-plan-rules"><strong>All rules required at the bar close</strong><ul>{plan.conditions.map((condition, index) => <li key={`${condition}-${index}`}>{CONDITION_LABELS[condition]}</li>)}</ul></div><p>Uses the fixed quantity entered above, not the plan’s risk percentage. This is a simulation, not a live signal.</p></section>}<p className="tnp-backtest-window-help">Recent 25% uses earlier bars to warm indicators, with no carried position. Signals start in the selected window and fill at the next open. This is not automatically an independent out-of-sample test.</p><div className="tnp-backtest-actions"><button ref={runButton} disabled={busy || !plan || !isCrypto} onClick={() => void run()}>{busy ? "Running…" : "Run backtest"}</button>{busy && <button type="button" onClick={cancel}>Stop waiting</button>}</div>{busy && <p className="tnp-backtest-progress" role="status">Requesting historical candles. Stopping ignores the response; it does not cancel the provider request.</p>}{message && <p className="tnp-backtest-feedback" role="status">{message}</p>}
    {result && metrics && <div className="tnp-backtest-results" aria-labelledby="backtest-results-title"><div className="tnp-backtest-header"><div><span className="tnp-eyebrow">SIMULATION RESULTS</span><h3 id="backtest-results-title">{result.name}</h3><p>{result.symbol.replace("USD","/USDT")} · {result.timeframe} · {result.side} · {result.evaluationBars} evaluation bars{result.warmupBars ? ` · ${result.warmupBars} earlier bars for warm-up` : ""}</p></div><span className="tnp-backtest-badge">Historical simulation</span></div>
      <nav className="tnp-results-nav" aria-label="Backtest result sections"><span>Explore results</span><a href="#sample-review-title">Sample</a><a href="#sensitivity-title">Costs</a><a href="#order-review-title">Exit ordering</a><a href="#split-review-title">Periods</a>{result.trades.length > 0 && <><a href="#outcomes-title">Outcomes</a><a href="#result-path-title">P&amp;L path</a><a href="#backtest-ledger-title">Trade ledger</a></>}</nav>
      <div className="tnp-backtest-window-summary"><span className="tnp-eyebrow">EVALUATION WINDOW</span><strong>{result.window === "full" ? "Full sample" : "Recent 25% of bars"}</strong><p>Evaluation window begins with the bar opened {new Date(result.evaluationStart * 1000).toISOString().slice(0,16).replace("T"," ")} UTC{result.dataMode === "historical-demo-shifted" ? " (shifted demo time)" : ""}. {result.window === "recent25" ? "Earlier bars warm indicators only; no prior positions carry over. Selecting or tuning after seeing this period can introduce bias." : "Signals use the full sample once indicator history is available."} Entries are at the following bar’s open.</p></div>
      {result.staleAtRun && <p className="tnp-analysis-note" role="status"><b>Stale history:</b> the latest completed candle was missing at run time. Results may not reflect recent market conditions.</p>}
      <dl className="tnp-backtest-grid"><div><dt>Net P&amp;L</dt><dd>{money(metrics.netPnl)}</dd><small>After modeled fees and slippage</small></div><div><dt>Simulated closes</dt><dd>{metrics.simulatedCloses}</dd><small>{metrics.winningCloses} wins · {metrics.losingCloses} losses · {metrics.breakevenCloses} flat</small></div><div><dt>Win rate</dt><dd>{metrics.winRate == null ? "—" : `${(metrics.winRate * 100).toFixed(1)}%`}</dd><small>Wins ÷ all closes, including flat</small></div><div><dt>Average net / close</dt><dd>{metrics.averageNetPnl == null ? "—" : money(metrics.averageNetPnl)}</dd><small>Mean of closed-trade net P&amp;L</small></div><div><dt>Profit factor</dt><dd>{metrics.profitFactor == null ? "—" : metrics.profitFactor.toFixed(2)}</dd><small>Net gains ÷ absolute net losses</small></div><div><dt>Realised drawdown</dt><dd>{money(metrics.maximumRealisedDrawdown)}</dd><small>After closes only; not intratrade</small></div></dl>
      {snapshot && <NinjaBacktestSample snapshot={snapshot} demo={result.dataMode === "historical-demo-shifted"} />}
      {snapshot && <NinjaBacktestSensitivity key={`cost-${snapshot.id}`} snapshot={snapshot} baseline={metrics} baselineTrades={result.trades} context={{ dataMode: result.dataMode, runAt: result.at, staleAtRun: result.staleAtRun }} />}
      {snapshot && <NinjaBacktestOrder key={`order-${snapshot.id}`} snapshot={snapshot} baseline={metrics} baselineTrades={result.trades} />}
      {snapshot && <NinjaBacktestSplit key={`split-${snapshot.id}`} snapshot={snapshot} context={{ dataMode: result.dataMode, runAt: result.at, staleAtRun: result.staleAtRun }} />}
      <NinjaBacktestOutcomes trades={result.trades} />
      <NinjaBacktestPath trades={result.trades} />
      <p className="tnp-analysis-note">{metrics.simulatedCloses < 30 ? "Small sample: results can be highly unstable. " : ""}{metrics.losingCloses === 0 ? "No losing closes makes profit factor unavailable. " : ""}This is a historical simulation; selecting or tuning a strategy after viewing results creates bias. Results do not predict future performance.</p>
      <p className="tnp-backtest-meta">Run {new Date(result.at).toLocaleString()} · First data bar opened {new Date(result.firstBar * 1000).toISOString()} · Last bar opened {new Date(result.lastBar * 1000).toISOString()} {result.dataMode === "historical-demo-shifted" ? "(shifted demo dates)" : ""}. Stop {result.stop}% · target {result.target}R · quantity {result.quantity} · fee {result.fee}% per fill · slippage {result.slippage}% per fill · fees {money(metrics.totalFees)}. Rules: {result.rules.join("; ")}.</p>
      <p className="tnp-backtest-meta">Save this simulation and its assumptions for later comparison. The download is a report, not an account backup.</p><button onClick={() => downloadText("tradingninjapro-backtest.json", JSON.stringify({ format: "TradingNinjaPro.backtest.v4", dataMode: result.dataMode, simulation: result, summary: metrics, executionDiagnostics: executionDiagnostics(result.trades), assumptions: "Signals at completed bar close at or after evaluationStart; earlier bars warm indicators only; no position carries into the evaluation window; entry at next open; one position; fixed units; stop first if stop and target hit in the same bar; stop gaps at open; no target gap improvement; final position closes at end. Fees and adverse slippage per fill as specified. No margin, funding or borrowing. Drawdown excludes intratrade moves. Win rate includes flat closes. Profit factor is null without losses; averages and win rate are null without closes. Staleness is evaluated at run time and does not update. bothLevelsTouched means both levels are inside the exit candle range; stop first is assumed, including when open is beyond target. openBeyondStop means the exit bar opened strictly beyond the stop, including possible entry-bar slippage cases; counts can overlap. Simulation is not a prediction or investment advice." }, null, 2))}>Download results (JSON)</button>
      {result.trades.length > 0 ? <NinjaBacktestLedger trades={result.trades} timeframe={result.timeframe} demo={result.dataMode === "historical-demo-shifted"} /> : <p className="tnp-backtest-meta">No signals led to a completed trade in this dataset.</p>}</div>}
  </section>;
}
