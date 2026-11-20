import type { BacktestTrade } from "./ninja-backtest.ts";

/** Descriptive statistics of simulated net close outcomes, not forecasts. */
export function backtestOutcomes(trades: BacktestTrade[]) {
  const ordered = trades.map((t) => t.pnl).sort((a, b) => a - b);
  const n = ordered.length;
  const median = n === 0 ? null : n % 2 ? ordered[Math.floor(n / 2)]! : (ordered[n / 2 - 1]! + ordered[n / 2]!) / 2;
  let wins = 0, losses = 0, winSum = 0, lossSum = 0;
  let winRun = 0, lossRun = 0, longestWinRun = 0, longestLossRun = 0;
  for (const { pnl } of trades) {
    if (pnl > 0) { wins++; winSum += pnl; winRun++; lossRun = 0; longestWinRun = Math.max(longestWinRun, winRun); }
    else if (pnl < 0) { losses++; lossSum += pnl; lossRun++; winRun = 0; longestLossRun = Math.max(longestLossRun, lossRun); }
    else { winRun = 0; lossRun = 0; }
  }
  return { median, averageWin: wins ? winSum / wins : null, averageLoss: losses ? lossSum / losses : null, longestWinRun, longestLossRun, wins, losses };
}
