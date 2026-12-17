import { describe, expect, it } from "vitest";
import {
  newPlan,
  TradeReviewSchema,
  type StrategyPlan,
} from "../ninja-workspace.ts";
import {
  runBacktest,
  selectCompletedBacktestCandles,
} from "../ninja-backtest.ts";
import { completedRsi } from "../ninja-indicator-alerts.ts";
import type { CandleData } from "../lib/indicators.ts";

/** v73 bundle B: the backtest entry rules no test ever exercised.
 *  Every existing backtest test used ["close-above-sma20"] only,
 *  so ema-cross-up, ema-cross-down and close-below-sma20 were
 *  never evaluated through runBacktest — plus the validation
 *  throws, a valid review, and the completedRsi length guard. */

const flatThen = (jump: number): CandleData[] =>
  Array.from({ length: 35 }, (_, i) => ({
    time: 1700000000 + i * 3600,
    open: i < 21 ? 100 : jump,
    high: i < 21 ? 100.5 : jump + 0.5,
    low: i < 21 ? 99.5 : jump - 0.5,
    close: i < 21 ? 100 : jump,
    volume: 1,
  }));
const down = (): CandleData[] =>
  Array.from({ length: 35 }, (_, i) => ({
    time: 1700000000 + i * 3600,
    open: i < 19 ? 100 : 99,
    high: i < 19 ? 100.5 : 99.5,
    low: i < 19 ? 99.5 : 98.5,
    close: i < 19 ? 100 : 99,
    volume: 1,
  }));
const up = (): CandleData[] =>
  Array.from({ length: 35 }, (_, i) => ({
    time: 1700000000 + i * 3600,
    open: i < 19 ? 99 : 100,
    high: i < 19 ? 99.5 : 100.5,
    low: i < 19 ? 98.5 : 99.5,
    close: i < 19 ? 99 : 100,
    volume: 1,
  }));
const config = { quantity: 1, feePercent: 0, slippagePercent: 0 };
const plan = (conditions: StrategyPlan["conditions"]) => ({
  ...newPlan(),
  conditions,
  stopPercent: 1,
  targetR: 1,
});

describe("v73 backtest EMA cross signals", () => {
  it("enters on an EMA cross up after flat bars", () => {
    // Both EMAs sit at 100 for 21 bars, so the jump bar satisfies
    // pf <= ps and f > s; entry is the next open. A step at bar 19
    // does NOT trigger this — the fast EMA is already above the
    // slow one before the slow EMA has a previous value.
    const trades = runBacktest(flatThen(110), plan(["ema-cross-up"]), config);
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({
      entryTime: 1700000000 + 22 * 3600,
      entry: 110,
      exit: 110,
      pnl: 0,
      reason: "end",
    });
  });

  it("enters on an EMA cross down after flat bars", () => {
    const trades = runBacktest(flatThen(90), plan(["ema-cross-down"]), config);
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({
      entryTime: 1700000000 + 22 * 3600,
      entry: 90,
      exit: 90,
      pnl: 0,
      reason: "end",
    });
  });
});

describe("v73 backtest close-below-SMA20 signal", () => {
  it("enters when the close drops below the 20-bar average", () => {
    const trades = runBacktest(down(), plan(["close-below-sma20"]), config);
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({
      entryTime: 1700000000 + 20 * 3600,
      entry: 99,
      exit: 99,
      pnl: 0,
      reason: "end",
    });
    expect(runBacktest(up(), plan(["close-below-sma20"]), config)).toEqual([]);
  });
});

describe("v73 backtest validation throws", () => {
  it("rejects an invalid timeframe, too much history and a bad evaluation time", () => {
    const data = up();
    expect(() =>
      selectCompletedBacktestCandles(
        data,
        "bad" as unknown as StrategyPlan["timeframe"],
        1800000000000,
      ),
    ).toThrow(/Invalid strategy timeframe/);
    expect(() =>
      selectCompletedBacktestCandles(
        Array.from({ length: 1001 }, () => ({ ...data[0]! })),
        "1h",
        1800000000000,
      ),
    ).toThrow(/maximum 1,000 bars/);
    expect(() => selectCompletedBacktestCandles(data, "1h", 0)).toThrow(
      /Invalid evaluation time/,
    );
  });

  it("rejects too few candles and out-of-range config", () => {
    expect(() => runBacktest(up().slice(0, 29), plan(["close-above-sma20"]), config)).toThrow(
      /30–1000/,
    );
    expect(() =>
      runBacktest(up(), plan(["close-above-sma20"]), { ...config, quantity: 0 }),
    ).toThrow(/Check quantity, fee and slippage limits/);
    expect(() =>
      runBacktest(up(), plan(["close-above-sma20"]), { ...config, feePercent: 6 }),
    ).toThrow(/Check quantity, fee and slippage limits/);
  });
});

describe("v73 valid trade review", () => {
  it("accepts a review whose checked indices are in range", () => {
    expect(
      TradeReviewSchema.safeParse({
        closedId: "1", planId: "2", planName: "test", rules: ["r"],
        checked: [0], notes: "", updatedAt: "2025-01-01T00:00:00.000Z",
      }).success,
    ).toBe(true);
  });
});

describe("v73 completed RSI length guard", () => {
  it("rejects more than 1,000 bars before validating any candle", () => {
    expect(() =>
      completedRsi(
        Array.from({ length: 1001 }, () => null) as unknown as CandleData[],
        "1h",
        1700000000000,
      ),
    ).toThrow(/Invalid candle history/);
  });
});
