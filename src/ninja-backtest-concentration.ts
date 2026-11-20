import type { BacktestTrade } from "./ninja-backtest.ts";

/** Describes the existing trade list; never reruns the strategy or changes its sequencing. */
export function backtestConcentration(trades: BacktestTrade[]) {
  if (!trades.every(({ pnl }) => Number.isFinite(pnl))) return null;
  const wins = trades.map((trade, index) => ({ pnl: trade.pnl, index })).filter(({ pnl }) => pnl > 0);
  // Exact equal values retain the earliest close.
  wins.sort((a, b) => b.pnl - a.pnl || a.index - b.index);
  if (!wins.length) return { wins: 0, largest: null, topThreeShare: null, netWithoutLargest: null };
  const grossWins = wins.reduce((sum, win) => sum + win.pnl, 0);
  const topThree = wins.slice(0, 3).reduce((sum, win) => sum + win.pnl, 0);
  const largest = wins[0]!;
  // Sum the remaining outcomes rather than subtracting from a rounded display total.
  const netWithoutLargest = trades.reduce((sum, trade, index) => sum + (index === largest.index ? 0 : trade.pnl), 0);
  if (![grossWins, topThree, netWithoutLargest].every(Number.isFinite) || grossWins <= 0) return null;
  return { wins: wins.length, largest: { pnl: largest.pnl, closeNumber: largest.index + 1 }, topThreeShare: topThree / grossWins, netWithoutLargest };
}
