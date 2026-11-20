import type { BacktestTrade } from "./ninja-backtest.ts";
import type { StrategyPlan } from "./ninja-workspace.ts";

const SECONDS: Record<StrategyPlan["timeframe"], number> = { "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400 };
/** Inclusive bar span, not exact holding time. Invalid timestamps are unavailable. */
export function tradeBarSpan(trade: BacktestTrade, timeframe: StrategyPlan["timeframe"]): number | null {
  const interval = SECONDS[timeframe];
  if (!interval || !Number.isSafeInteger(trade.entryTime) || !Number.isSafeInteger(trade.exitTime) || trade.entryTime <= 0 || trade.exitTime < trade.entryTime) return null;
  const difference = trade.exitTime - trade.entryTime;
  if (!Number.isSafeInteger(difference) || difference % interval !== 0) return null;
  const bars = difference / interval + 1;
  return Number.isSafeInteger(bars) ? bars : null;
}
/** All-or-nothing summary: never silently omit malformed trade times. */
export function summariseBarSpans(trades: BacktestTrade[], timeframe: StrategyPlan["timeframe"]) {
  if (!trades.length) return null;
  const spans = trades.map((trade) => tradeBarSpan(trade, timeframe));
  if (spans.some((v) => v == null)) return null;
  const sorted = (spans as number[]).sort((a,b) => a-b), n = sorted.length, mid = Math.floor(n / 2);
  return { median: n % 2 ? sorted[mid]! : sorted[mid-1]! + (sorted[mid]! - sorted[mid-1]!) / 2, longest: sorted[n-1]!, sameBar: sorted.filter((v) => v === 1).length, total: n };
}
