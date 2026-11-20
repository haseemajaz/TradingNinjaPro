import type { BacktestTrade } from "./ninja-backtest.ts";

export const EXIT_REASONS = ["stop", "target", "end"] as const;
export type ExitReason = typeof EXIT_REASONS[number];
export const EXIT_LABELS: Record<ExitReason, string> = { stop: "Stop", target: "Target", end: "End of data" };

/** Net closed-trade outcomes by simulated exit reason, after fees and slippage. */
export function breakdownByExit(trades: BacktestTrade[]) {
  return EXIT_REASONS.map((reason) => {
    const matches = trades.filter((trade) => trade.reason === reason);
    return { reason, count: matches.length, netPnl: matches.reduce((sum, trade) => sum + trade.pnl, 0) };
  });
}

/** Machine-readable rows; numeric values remain unrounded. JSON retains the run context. */
export function backtestTradesCsv(trades: BacktestTrade[]): string {
  const header = "entry_bar_open_utc,exit_bar_open_utc,side,entry_price,exit_price,quantity,fees_usdt,net_pnl_usdt,exit_reason,both_levels_touched,open_beyond_stop";
  const rows = trades.map((t) => [new Date(t.entryTime * 1000).toISOString(), new Date(t.exitTime * 1000).toISOString(), t.side, t.entry, t.exit, t.quantity, t.fees, t.pnl, t.reason, t.bothLevelsTouched, t.openBeyondStop].join(","));
  return [header, ...rows].join("\r\n") + "\r\n";
}

/** Counts may overlap; they describe the model's exit bar, not actual market paths. */
export function executionDiagnostics(trades: BacktestTrade[]) {
  return { bothLevelsTouched: trades.filter((t) => t.bothLevelsTouched).length, openBeyondStop: trades.filter((t) => t.openBeyondStop).length };
}
