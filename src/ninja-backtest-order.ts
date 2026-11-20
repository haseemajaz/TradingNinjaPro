import { runTargetFirstInsideBacktest, summarizeBacktest, type BacktestTrade } from "./ninja-backtest.ts";
import type { SensitivitySnapshot } from "./ninja-backtest-sensitivity.ts";

/** Same data, configuration and model, except ambiguous interior-open exits favor target. */
export function compareIntrabarOrder(snapshot: SensitivitySnapshot) {
  const trades = runTargetFirstInsideBacktest(snapshot.bars, snapshot.plan, snapshot.config);
  return { trades, summary: summarizeBacktest(trades) };
}

/** Count only exits for which this alternative actually changes the tie-break. */
export function countInteriorAmbiguities(trades: BacktestTrade[], snapshot: SensitivitySnapshot) {
  const byTime = new Map(snapshot.bars.map((bar) => [bar.time, bar]));
  return trades.reduce((count, trade) => {
    if (!trade.bothLevelsTouched) return count;
    const open = byTime.get(trade.exitTime)?.open;
    const distance = trade.entry * snapshot.plan.stopPercent / 100;
    const stop = trade.entry + (trade.side === "long" ? -distance : distance);
    const target = trade.entry + (trade.side === "long" ? distance : -distance) * snapshot.plan.targetR;
    return open != null && open > Math.min(stop, target) && open < Math.max(stop, target) ? count + 1 : count;
  }, 0);
}
