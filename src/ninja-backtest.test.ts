import { describe, it, expect } from "vitest";
import { newPlan, type StrategyPlan } from "./ninja-workspace.ts";
import { runBacktest, selectCompletedBacktestCandles } from "./ninja-backtest.ts";
import type { CandleData } from "./lib/indicators.ts";
const bars = (): CandleData[] => Array.from({ length: 35 }, (_,i) => ({ time: 1700000000 + i*3600, open:i < 19 ? 99 : 100, high:i < 19 ? 99.5 : 100.5, low:i < 19 ? 98.5 : 99.5, close:i < 19 ? 99 : 100, volume:1 }));
const plan = () => ({ ...newPlan(), conditions: ["close-above-sma20"] as const, stopPercent:1, targetR:1 });
const config = { quantity:1, feePercent:0, slippagePercent:0 };
describe("crypto backtest", () => {
  it("rejects malformed runtime strategy sides and unknown rules instead of silently simulating", () => {
    const good = { ...plan(), conditions: [...plan().conditions] };
    const badSide = { ...good, side: "sideways" } as unknown as StrategyPlan;
    const badRule = { ...good, conditions: ["unknown-rule"] } as unknown as StrategyPlan;
    const noRules = { ...good, conditions: null } as unknown as StrategyPlan;
    for (const invalid of [badSide, badRule, noRules]) expect(() => runBacktest(bars(), invalid, config)).toThrow(/valid strategy/);
  });
  it("uses completed signal close and next open and resolves ambiguous candles conservatively", () => {
    const data=bars(); data[20]={...data[20]!,high:102,low:98};
    const trades=runBacktest(data,{...plan(),conditions:[...plan().conditions]},config);
    expect(trades[0]?.entryTime).toBe(data[20]!.time); expect(trades[0]?.reason).toBe("stop"); expect(trades[0]?.pnl).toBe(-1);
  });
  it("fills adverse stop gaps at the open and accounts for costs", () => {
    const data=bars(); data[21]={...data[21]!,open:85,high:86,low:84,close:85};
    const trades=runBacktest(data,{...plan(),conditions:[...plan().conditions]},{...config,feePercent:0.1});
    expect(trades[0]?.reason).toBe("stop"); expect(trades[0]?.exit).toBe(85); expect(trades[0]?.fees).toBeCloseTo(.185); expect(trades[0]?.pnl).toBeCloseTo(-15.185);
  });
  it("closes open positions on the last bar and charges adverse slippage on both fills", () => {
    const trades=runBacktest(bars(),{...plan(),conditions:[...plan().conditions],stopPercent:20,targetR:2},{...config,slippagePercent:.1});
    expect(trades).toHaveLength(1); expect(trades[0]?.reason).toBe("end"); expect(trades[0]?.entry).toBeCloseTo(100.1); expect(trades[0]?.exit).toBeCloseTo(99.9); expect(trades[0]?.pnl).toBeCloseTo(-.2);
  });
  it("rejects missing bars rather than filling at a misleading next open", () => {
    const data = bars(); data.splice(5, 1);
    expect(() => runBacktest(data, { ...plan(), conditions: [...plan().conditions] }, config)).toThrow(/gapped/);
  });
  it("rejects short targets at or below zero and malformed candles", () => {
    expect(()=>runBacktest(bars(),{...plan(),conditions:[...plan().conditions],side:"short",stopPercent:20,targetR:5},config)).toThrow(/above zero/);
    const bad=bars(); bad[4]={...bad[4]!,time:bad[3]!.time}; expect(()=>runBacktest(bad,{...plan(),conditions:[...plan().conditions]},config)).toThrow(/unordered/);
  });
});

describe("short simulation execution assumptions", () => {
  it("uses the worse open when a short stop gaps and charges both fills", () => {
    const data = bars(); data[21] = { ...data[21]!, open: 110, high: 111, low: 109, close: 110 };
    const trades = runBacktest(data, { ...plan(), conditions: [...plan().conditions], side: "short" }, { ...config, feePercent: 0.1 });
    expect(trades[0]).toMatchObject({ reason: "stop", side: "short", exit: 110 });
    expect(trades[0]!.pnl).toBeCloseTo(-10.21);
  });
  it("does not grant a short target price improvement on a favorable gap", () => {
    const data = bars(); data[21] = { ...data[21]!, open: 90, high: 91, low: 89, close: 90 };
    const trades = runBacktest(data, { ...plan(), conditions: [...plan().conditions], side: "short" }, config);
    expect(trades[0]).toMatchObject({ reason: "target", exit: 99 });
  });
});


describe("provider response validation before backtesting", () => {
  const now = (1700000000 + 34 * 3600) * 1000;
  it("excludes only a valid forming candle and includes a bar at the close boundary", () => {
    const data = bars();
    expect(selectCompletedBacktestCandles(data, "1h", now)).toHaveLength(34);
    expect(selectCompletedBacktestCandles(data, "1h", now + 3600_000)).toHaveLength(35);
  });
  it("rejects a malformed forming bar instead of hiding it through filtering", () => {
    const data = bars(); data[34] = { ...data[34]!, high: 1 };
    expect(() => selectCompletedBacktestCandles(data, "1h", now)).toThrow(/invalid/);
  });
  it("rejects future, duplicate, gapped, and nonfinite-volume bars even at the end", () => {
    const future = bars(); future[34] = { ...future[34]!, time: future[34]!.time + 3600 };
    const duplicate = bars(); duplicate[34] = { ...duplicate[34]!, time: duplicate[33]!.time };
    const gap = bars(); gap.splice(33, 1);
    const volume = bars(); volume[34] = { ...volume[34]!, volume: NaN };
    expect(() => selectCompletedBacktestCandles(future, "1h", now + 3600_000)).toThrow(/gapped/);
    expect(() => selectCompletedBacktestCandles(bars(), "1h", now - 1000)).toThrow(/future/);
    for (const data of [duplicate, gap, volume]) expect(() => selectCompletedBacktestCandles(data, "1h", now)).toThrow();
  });
  it("does not change already exited trades when later candles change", () => {
    const data = bars(); data[20] = { ...data[20]!, high: 102, low: 98 };
    const changed = data.map((c, i) => i >= 30 ? { ...c, open: 150, high: 151, low: 149, close: 150 } : c);
    const rules = { ...plan(), conditions: [...plan().conditions] };
    const early = (input: CandleData[]) => runBacktest(input, rules, config).filter((t) => t.exitTime < data[30]!.time && t.reason !== "end");
    expect(early(data).length).toBeGreaterThan(0); expect(early(changed)).toEqual(early(data));
  });
});

describe("evaluation boundaries", () => {
  it("warms indicators on earlier bars without carrying a position into the window", () => {
    const data = bars();
    const rules = { ...plan(), conditions: [...plan().conditions], stopPercent: 20, targetR: 2 };
    const full = runBacktest(data, rules, config);
    const recent = runBacktest(data, rules, { ...config, startSignalIndex: 27 });
    expect(full[0]!.entryTime).toBe(data[20]!.time);
    expect(recent[0]!.entryTime).toBe(data[28]!.time);
    expect(recent[0]!.reason).toBe("end");
    expect(recent.every((t) => t.entryTime > data[27]!.time)).toBe(true);
  });
  it("does not allow a signal before the boundary to enter at the boundary", () => {
    const data = bars(); data[21] = { ...data[21]!, open: 99, high: 99.5, low: 98.5, close: 99 };
    const rules = { ...plan(), conditions: [...plan().conditions], stopPercent: 20, targetR: 2 };
    const trades = runBacktest(data, rules, { ...config, startSignalIndex: 21 });
    expect(trades.every((t) => t.entryTime > data[21]!.time)).toBe(true);
  });
  it("rejects invalid boundaries rather than silently shifting them", () => {
    for (const index of [-1, 34, 1.5, NaN]) expect(() => runBacktest(bars(), { ...plan(), conditions: [...plan().conditions] }, { ...config, startSignalIndex: index })).toThrow(/boundary/);
  });
});


describe("exit-bar model diagnostics", () => {
  const rules = () => ({ ...plan(), conditions: [...plan().conditions] });
  it("flags both touched levels while preserving conservative stop-first fills", () => {
    const data = bars(); data[20] = { ...data[20]!, high: 102, low: 98 };
    expect(runBacktest(data, rules(), config)[0]).toMatchObject({ reason: "stop", exit: 99, bothLevelsTouched: true, openBeyondStop: false });
  });
  it("flags an adverse long open, including when both levels are touched", () => {
    const data = bars(); data[21] = { ...data[21]!, open: 98, high: 102, low: 97, close: 100 };
    expect(runBacktest(data, rules(), config)[0]).toMatchObject({ reason: "stop", exit: 98, bothLevelsTouched: true, openBeyondStop: true });
  });
  it("flags short adverse opens but not a favorable target gap", () => {
    const bad = bars(); bad[21] = { ...bad[21]!, open: 110, high: 111, low: 109, close: 110 };
    const good = bars(); good[21] = { ...good[21]!, open: 90, high: 91, low: 89, close: 90 };
    expect(runBacktest(bad, { ...rules(), side: "short" }, config)[0]).toMatchObject({ reason: "stop", openBeyondStop: true, bothLevelsTouched: false });
    expect(runBacktest(good, { ...rules(), side: "short" }, config)[0]).toMatchObject({ reason: "target", openBeyondStop: false, bothLevelsTouched: false });
  });
  it("includes entry-bar slippage and treats equality at the stop as not beyond", () => {
    const data = bars();
    expect(runBacktest(data, { ...rules(), stopPercent: 0.1 }, { ...config, slippagePercent: 1 })[0]).toMatchObject({ reason: "stop", openBeyondStop: true });
    const equal = bars(); equal[21] = { ...equal[21]!, open: 99, high: 99.5, low: 98.5, close: 99 };
    expect(runBacktest(equal, rules(), config)[0]).toMatchObject({ reason: "stop", exit: 99, openBeyondStop: false });
  });
});
