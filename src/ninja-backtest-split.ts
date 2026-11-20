import { runBacktest, summarizeBacktest } from "./ninja-backtest.ts";
import type { SensitivitySnapshot } from "./ninja-backtest-sensitivity.ts";

/** Two independent runs: early data ends at the split; recent indicators warm on earlier bars. */
export function chronologicalSplit(snapshot: SensitivitySnapshot) {
  const boundary = Math.floor(snapshot.bars.length * 0.75);
  if (boundary < 30) throw new Error("At least 40 completed bars are needed for this split review.");
  const earlyBars = snapshot.bars.slice(0, boundary);
  const originalCosts = { ...snapshot.config };
  const earlyTrades = runBacktest(earlyBars, snapshot.plan, { ...originalCosts, startSignalIndex: 0 });
  const recentTrades = runBacktest(snapshot.bars, snapshot.plan, { ...originalCosts, startSignalIndex: boundary });
  return {
    boundary,
    early: { count: boundary, first: earlyBars[0]!.time, last: earlyBars[boundary - 1]!.time, trades: earlyTrades, summary: summarizeBacktest(earlyTrades) },
    recent: { count: snapshot.bars.length - boundary, first: snapshot.bars[boundary]!.time, last: snapshot.bars.at(-1)!.time, trades: recentTrades, summary: summarizeBacktest(recentTrades) },
  };
}

/** Portable research record of the existing split, not an account backup or import. */
export function chronologicalSplitReport(snapshot: SensitivitySnapshot, split: ReturnType<typeof chronologicalSplit>, context: { dataMode: string; runAt: string; staleAtRun: boolean }) {
  const { plan, bars, config } = snapshot;
  const period = (part: typeof split.early, startSignalIndex: number) => ({
    count: part.count, first: part.first, last: part.last,
    config: { quantity: config.quantity, feePercent: config.feePercent, slippagePercent: config.slippagePercent, startSignalIndex },
    summary: { ...part.summary }, trades: part.trades.map((trade) => ({ ...trade })),
  });
  return {
    format: "TradingNinjaPro.period-comparison.v1",
    engine: "TradingNinjaPro.backtest-engine.v1",
    context: { ...context, mainEvaluationStartSignalIndex: config.startSignalIndex ?? 0, caveat: "Historical simulation; demo timestamps are shifted. Staleness is assessed at the original run. Market data can be inaccurate or stale; no prediction or advice." },
    plan: { name: plan.name, asset: plan.asset, timeframe: plan.timeframe, side: plan.side, conditions: [...plan.conditions], stopPercent: plan.stopPercent, targetR: plan.targetR },
    candles: bars.map((bar) => ({ time: bar.time, open: bar.open, high: bar.high, low: bar.low, close: bar.close, ...(Object.hasOwn(bar, "volume") ? { volume: bar.volume } : {}) })),
    boundary: split.boundary,
    earlier: period(split.early, 0),
    recent: period(split.recent, split.boundary),
    assumptions: "Use the first boundary candles for the earlier run; the recent run uses all candles with startSignalIndex at boundary, prior bars for indicator warm-up and no carried position. Both use original quantity and cost assumptions; the main evaluation window does not change these two periods. Signals are evaluated on completed bar closes and entries are at the next open. One position at a time, fixed units, stop first if both levels are touched, adverse stop gaps use the open, targets receive no gap improvement, final positions close at end of each run. Fees and adverse slippage per fill as specified. No margin, spread, funding, borrowing, liquidity or market impact; drawdown is realised-only. Earlier and recent periods differ in length and forced closes and reset can change sequences. Not automatically independent out-of-sample or walk-forward testing; selection after seeing either period can introduce bias. Bar timestamps are opens, not exact fills. No guarantee of data accuracy or replay compatibility with future code.",
  };
}
