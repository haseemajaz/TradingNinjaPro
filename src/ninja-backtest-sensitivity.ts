import { runBacktest, summarizeBacktest, type BacktestConfig, type BacktestTrade } from "./ninja-backtest.ts";
import type { CandleData } from "./lib/indicators.ts";
import type { StrategyPlan } from "./ninja-workspace.ts";

export type SensitivitySnapshot = { id: number; bars: CandleData[]; plan: StrategyPlan; config: BacktestConfig };
/** Re-run the complete model: entry slippage can change levels and future trades. */
export function higherCostScenario(snapshot: SensitivitySnapshot) {
  const feePercent = Math.min(5, snapshot.config.feePercent * 2);
  const slippagePercent = Math.min(5, snapshot.config.slippagePercent * 2);
  const trades = runBacktest(snapshot.bars, snapshot.plan, { ...snapshot.config, feePercent, slippagePercent });
  return { feePercent, slippagePercent, trades, summary: summarizeBacktest(trades) };
}

/** A separate research report, not a backup or an importable workspace file. */
export function sensitivityReport(snapshot: SensitivitySnapshot, baselineTrades: BacktestTrade[], scenario: ReturnType<typeof higherCostScenario>, context: { dataMode: string; runAt: string; staleAtRun: boolean }) {
  const { plan, bars, config } = snapshot;
  return {
    format: "TradingNinjaPro.cost-comparison.v1",
    engine: "TradingNinjaPro.backtest-engine.v1",
    context: { ...context, caveat: "Historical simulation; demo timestamps are shifted. No prediction, advice, account equity or intratrade drawdown. Market data can be stale or inaccurate." },
    plan: { name: plan.name, asset: plan.asset, timeframe: plan.timeframe, side: plan.side, conditions: [...plan.conditions], stopPercent: plan.stopPercent, targetR: plan.targetR },
    candles: bars.map((bar) => ({ ...bar })),
    original: { config: { ...config }, summary: summarizeBacktest(baselineTrades), trades: baselineTrades.map((trade) => ({ ...trade })) },
    higherCost: { config: { ...config, feePercent: scenario.feePercent, slippagePercent: scenario.slippagePercent }, summary: { ...scenario.summary }, trades: scenario.trades.map((trade) => ({ ...trade })) },
    assumptions: "Signals use completed closes at or after startSignalIndex, with earlier bars for indicator warm-up; entries are at next open, one position at a time, fixed quantity. Stop is first when both levels are touched; stops can gap, target gaps get no improvement, and any final open position is closed at end of data. Fees and adverse slippage apply per fill. No margin, spread, funding, borrowing, liquidity or market impact is modeled; drawdown is realised-only. Costs are doubled independently and capped at 5%; zero remains zero. Slippage can change trade sequence. Bar timestamps are opens, not exact fill times. No guarantee of provider data accuracy or replay compatibility with future code versions.",
  };
}
