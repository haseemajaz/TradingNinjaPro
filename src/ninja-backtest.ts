import { ema, rsi, sma, type CandleData } from "./lib/indicators.ts";
import { ConditionSchema, type StrategyPlan } from "./ninja-workspace.ts";

export type BacktestTrade = { entryTime: number; exitTime: number; side: "long" | "short"; entry: number; exit: number; quantity: number; fees: number; pnl: number; reason: "stop" | "target" | "end"; bothLevelsTouched: boolean; openBeyondStop: boolean };
export type BacktestConfig = { quantity: number; feePercent: number; slippagePercent: number; startSignalIndex?: number };

const PERIOD_SECONDS = { "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400 } as const;
function validateHistory(candles: CandleData[], timeframe: StrategyPlan["timeframe"]): number {
  const interval = PERIOD_SECONDS[timeframe];
  if (!interval) throw new Error("Invalid strategy timeframe.");
  if (!Array.isArray(candles) || candles.length > 1000) throw new Error("Invalid candle history: maximum 1,000 bars.");
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (!c || !Number.isInteger(c.time) || c.time <= 0 || c.time > 8640000000000) throw new Error("Provider returned an invalid candle timestamp.");
    if (![c.open,c.high,c.low,c.close].every(Number.isFinite) || c.open <= 0 || c.close <= 0 || c.low <= 0 || c.high > 1e12 || c.high < Math.max(c.open,c.close) || c.low > Math.min(c.open,c.close) || (c.volume != null && (!Number.isFinite(c.volume) || c.volume < 0)) || (i > 0 && c.time <= candles[i-1]!.time)) throw new Error("Provider returned invalid or unordered candles.");
    if (i > 0 && c.time - candles[i-1]!.time !== interval) throw new Error("Provider returned gapped candle history; backtest stopped.");
  }
  return interval;
}

/** Validate the entire provider response, including forming bars, before excluding them. */
export function selectCompletedBacktestCandles(data: CandleData[], timeframe: StrategyPlan["timeframe"], now: number): CandleData[] {
  const seconds = validateHistory(data, timeframe);
  if (!Number.isFinite(now) || now <= 0) throw new Error("Invalid evaluation time.");
  if (data.some((c) => c.time * 1000 > now)) throw new Error("Provider returned future-dated candles.");
  return data.filter((c) => (c.time + seconds) * 1000 <= now);
}

/** One position at a time, no lookahead: signal on close; entry at next open. */
export function runBacktest(candles: CandleData[], plan: StrategyPlan, config: BacktestConfig): BacktestTrade[] {
  return simulateBacktest(candles, plan, config, false);
}

/** Research-only alternative; does not change the standard stop-first model. */
export function runTargetFirstInsideBacktest(candles: CandleData[], plan: StrategyPlan, config: BacktestConfig): BacktestTrade[] {
  return simulateBacktest(candles, plan, config, true);
}

function simulateBacktest(candles: CandleData[], plan: StrategyPlan, config: BacktestConfig, targetFirstInside: boolean): BacktestTrade[] {
  if (candles.length < 30 || candles.length > 1000) throw new Error("Backtest requires 30–1000 completed candles.");
  if (!Number.isFinite(config.quantity) || config.quantity <= 0 || config.quantity > 1000 || !Number.isFinite(config.feePercent) || config.feePercent < 0 || config.feePercent > 5 || !Number.isFinite(config.slippagePercent) || config.slippagePercent < 0 || config.slippagePercent > 5) throw new Error("Check quantity, fee and slippage limits.");
  if (!plan || (plan.side !== "long" && plan.side !== "short") || !Array.isArray(plan.conditions) || plan.conditions.length < 1 || plan.conditions.length > 6 || !plan.conditions.every((condition) => ConditionSchema.safeParse(condition).success) || !Number.isFinite(plan.stopPercent) || plan.stopPercent <= 0 || plan.stopPercent > 50 || !Number.isFinite(plan.targetR) || plan.targetR <= 0 || plan.targetR > 20) throw new Error("Choose valid strategy rules, stop and target.");
  if (plan.side === "short" && plan.stopPercent * plan.targetR >= 100) throw new Error("Short target must remain above zero. Reduce stop distance or target multiple.");
  validateHistory(candles, plan.timeframe);
  // Prior bars warm indicators only; no order or position may cross the boundary.
  const startSignalIndex = config.startSignalIndex ?? 0;
  if (!Number.isInteger(startSignalIndex) || startSignalIndex < 0 || startSignalIndex >= candles.length - 1) throw new Error("Invalid backtest evaluation boundary.");
  const lookup = (a: { time: number; value: number }[]) => new Map(a.map((p) => [p.time, p.value]));
  const fast = lookup(ema(candles,9)), slow = lookup(ema(candles,21)), rsis = lookup(rsi(candles,14)), averages = lookup(sma(candles,20));
  const signal = (i: number) => {
    if (i < 1) return false;
    const c = candles[i]!, prev = candles[i-1]!, f = fast.get(c.time), s = slow.get(c.time), pf = fast.get(prev.time), ps = slow.get(prev.time), r = rsis.get(c.time), avg = averages.get(c.time);
    return plan.conditions.every((rule) => {
      switch(rule) {
        case "ema-cross-up": return f != null && s != null && pf != null && ps != null && pf <= ps && f > s;
        case "ema-cross-down": return f != null && s != null && pf != null && ps != null && pf >= ps && f < s;
        case "rsi-below-30": return r != null && r < 30;
        case "rsi-above-70": return r != null && r > 70;
        case "close-above-sma20": return avg != null && c.close > avg;
        case "close-below-sma20": return avg != null && c.close < avg;
      }
    });
  };
  const long = plan.side === "long", slip = config.slippagePercent / 100, fee = config.feePercent / 100;
  let pending = false;
  let position: { time: number; entry: number; stop: number; target: number } | null = null;
  const trades: BacktestTrade[] = [];
  for (let i = 0; i < candles.length; i++) {
    const bar = candles[i]!;
    if (pending) {
      const entry = bar.open * (long ? 1 + slip : 1 - slip), distance = entry * plan.stopPercent / 100;
      const stop = entry + (long ? -distance : distance), target = entry + (long ? distance : -distance) * plan.targetR;
      if (![entry, stop, target].every((value) => Number.isFinite(value) && value > 0) || stop === entry || target === entry) throw new Error("Trade levels cannot be represented accurately for this price and strategy.");
      position = { time: bar.time, entry, stop, target };
      pending = false;
    }
    if (position) {
      const hitStop = long ? bar.low <= position.stop : bar.high >= position.stop;
      const hitTarget = long ? bar.high >= position.target : bar.low <= position.target;
      const openInside = bar.open > Math.min(position.stop, position.target) && bar.open < Math.max(position.stop, position.target);
      const chooseTargetFirst = targetFirstInside && hitStop && hitTarget && openInside;
      const reason: BacktestTrade["reason"] | null = chooseTargetFirst ? "target" : hitStop ? "stop" : hitTarget ? "target" : i === candles.length - 1 ? "end" : null;
      if (reason) {
        // The standard model assumes stop first; the research alternative can select
        // target first only when the open is strictly between the two levels. Gaps through
        // a stop fill at the worse open; targets do not receive gap improvement.
        const raw = reason === "stop" ? (long ? Math.min(position.stop, bar.open) : Math.max(position.stop, bar.open)) : reason === "target" ? position.target : bar.close;
        const exit = raw * (long ? 1 - slip : 1 + slip);
        const fees = (position.entry + exit) * config.quantity * fee;
        const pnl = (exit - position.entry) * (long ? 1 : -1) * config.quantity - fees;
        trades.push({ entryTime: position.time, exitTime: bar.time, side: plan.side, entry: position.entry, exit, quantity: config.quantity, fees, pnl, reason, bothLevelsTouched: hitStop && hitTarget, openBeyondStop: reason === "stop" && (long ? bar.open < position.stop : bar.open > position.stop) });
        position = null;
      }
    }
    if (!position && i >= startSignalIndex && i < candles.length - 1 && signal(i)) pending = true;
  }
  return trades;
}

/** Closed-trade statistics only. No account equity, annualization, or intrabar valuation. */
export function summarizeBacktest(trades: BacktestTrade[]) {
  let netPnl = 0, totalFees = 0, peak = 0, maximumRealisedDrawdown = 0;
  let winningCloses = 0, losingCloses = 0, breakevenCloses = 0, grossWins = 0, grossLosses = 0;
  for (const trade of trades) {
    netPnl += trade.pnl; totalFees += trade.fees;
    peak = Math.max(peak, netPnl);
    maximumRealisedDrawdown = Math.max(maximumRealisedDrawdown, peak - netPnl);
    if (trade.pnl > 0) { winningCloses++; grossWins += trade.pnl; }
    else if (trade.pnl < 0) { losingCloses++; grossLosses += -trade.pnl; }
    else breakevenCloses++;
  }
  return { simulatedCloses: trades.length, netPnl, totalFees, maximumRealisedDrawdown,
    winningCloses, losingCloses, breakevenCloses,
    winRate: trades.length ? winningCloses / trades.length : null,
    averageNetPnl: trades.length ? netPnl / trades.length : null,
    profitFactor: grossLosses > 0 ? grossWins / grossLosses : null };
}
