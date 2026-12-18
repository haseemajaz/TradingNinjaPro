import { describe, expect, it } from "vitest";
import { snapshotIsStale, technicalSnapshot } from "./ninja-technical-snapshot.ts";
import type { CandleData } from "./lib/indicators.ts";
const now = 1_800_000_000_000;
const candles = (): CandleData[] => Array.from({ length: 75 }, (_, i) => ({ time: now / 1000 - (74 - i) * 3600, open: 100, high: 101, low: 99, close: 100, volume: 4 }));
describe("technical snapshot", () => {
  it("uses completed candles and reports neutral flat-price indicators", () => {
    const data = candles(); data[data.length - 1] = { ...data.at(-1)!, high: 999, close: 999 };
    const s = technicalSnapshot(data, "1h", now);
    expect(s.bars).toBe(74); expect(s.barTime).toBe(data[73]!.time); expect(s.close).toBe(100); expect(s.rsi).toBe(50); expect(s.sma20).toBe(100); expect(s.ema50).toBe(100); expect(s.atr14).toBe(2); expect(s.atrPercent).toBe(2); expect(s.macdHistogram).toBeCloseTo(0); expect(s.low20).toBe(99); expect(s.high20).toBe(101); expect(s.changePercent).toBe(0); expect(s.stale).toBe(false);
  });
  it("computes Bollinger position and relative volume from completed bars", () => {
    const data = candles();
    for (let i = 54; i <= 73; i++) { const v = 100 + i - 54; data[i] = { ...data[i]!, open: v, high: v + 1, low: v - 1, close: v, volume: i === 73 ? 8 : 4 }; }
    data[74] = { ...data[74]!, volume: 1000 }; // forming volume must not contribute
    const s = technicalSnapshot(data, "1h", now), upper = 109.5 + 2 * Math.sqrt(33.25), lower = 109.5 - 2 * Math.sqrt(33.25);
    expect(s.bollingerUpper).toBeCloseTo(upper); expect(s.bollingerLower).toBeCloseTo(lower); expect(s.bollingerPercentB).toBeCloseTo((119 - lower) / (upper - lower)); expect(s.relativeVolume).toBe(2);
  });
  it("returns unavailable rather than inventing ratios for zero bands and missing or zero volume", () => {
    const data = candles(); expect(technicalSnapshot(data, "1h", now).bollingerPercentB).toBeNull();
    data[60] = { ...data[60]!, volume: undefined }; expect(technicalSnapshot(data, "1h", now).relativeVolume).toBeNull();
    for (let i = 53; i <= 72; i++) data[i] = { ...data[i]!, volume: 0 }; expect(technicalSnapshot(data, "1h", now).relativeVolume).toBeNull();
  });
  it("updates freshness when a further candle should have closed", () => {
    const bar = now / 1000 - 3600;
    expect(snapshotIsStale(bar, "1h", now)).toBe(false);
    expect(snapshotIsStale(bar, "1h", now + 3_599_999)).toBe(false);
    expect(snapshotIsStale(bar, "1h", now + 3_600_000)).toBe(true);
  });
  it("flags stale but otherwise valid history", () => { expect(technicalSnapshot(candles().slice(0, -3), "1h", now).stale).toBe(true); });
  it("rejects gaps, duplicates, future, invalid OHLC, nonfinite volume, and insufficient bars", () => {
    const cases: CandleData[][] = [];
    const absent = candles(); absent[10] = null as unknown as CandleData; cases.push(absent);
    const gap = candles(); gap.splice(10, 1); cases.push(gap);
    const duplicate = candles(); duplicate[10] = { ...duplicate[10]!, time: duplicate[9]!.time }; cases.push(duplicate);
    const future = candles(); future[74] = { ...future[74]!, time: future[74]!.time + 3600 }; cases.push(future);
    const bad = candles(); bad[20] = { ...bad[20]!, high: 95 }; cases.push(bad);
    const volume = candles(); volume[20] = { ...volume[20]!, volume: NaN }; cases.push(volume);
    const extreme = candles(); extreme[73] = { ...extreme[73]!, low: 1e-320, close: 1e-320 }; cases.push(extreme);
    cases.push(candles().slice(-20));
    for (const input of cases) expect(() => technicalSnapshot(input, "1h", now)).toThrow();
  });
  it("rejects histories over 1,000 bars, a non-array history and a non-finite now", () => {
    const over = Array.from({ length: 1001 }, (_, i) => ({ time: now / 1000 - (1000 - i) * 3600, open: 100, high: 101, low: 99, close: 100, volume: 4 }));
    expect(() => technicalSnapshot(over, "1h", now)).toThrow("Invalid candle history.");
    expect(() => technicalSnapshot(null as unknown as CandleData[], "1h", now)).toThrow("Invalid candle history.");
    expect(() => technicalSnapshot(candles(), "1h", NaN)).toThrow("Invalid candle history.");
  });
});

describe("completed-bar price context", () => {
  it("calculates SMA distance and range location from the same completed 20 bars", () => {
    const data = candles();
    data[73] = { ...data[73]!, open: 100, high: 120, low: 99, close: 120 };
    data[74] = { ...data[74]!, open: 100, high: 999, low: 1, close: 999 };
    const s = technicalSnapshot(data, "1h", now);
    expect(s.sma20).toBe(101); expect(s.low20).toBe(99); expect(s.high20).toBe(120);
    expect(s.priceVsSma20Percent).toBeCloseTo(19 / 101 * 100); expect(s.rangePositionPercent).toBe(100);
  });
  it("reports negative SMA distance and a close at the range low", () => {
    const data = candles(); data[73] = { ...data[73]!, close: 99 };
    const s = technicalSnapshot(data, "1h", now);
    expect(s.priceVsSma20Percent).toBeCloseTo((99 - 99.95) / 99.95 * 100); expect(s.rangePositionPercent).toBe(0);
  });
  it("returns null for a zero-width range and zero SMA distance on flat bars", () => {
    const data = candles().map((c) => ({ ...c, high: 100, low: 100 }));
    const s = technicalSnapshot(data, "1h", now);
    expect(s.priceVsSma20Percent).toBe(0); expect(s.rangePositionPercent).toBeNull();
  });
  it("does not let older bars or an unfinished candle change the 20-bar range", () => {
    const data = candles(); data[30] = { ...data[30]!, high: 500, low: 1 }; data[74] = { ...data[74]!, high: 1000, low: 1 };
    const s = technicalSnapshot(data, "1h", now);
    expect(s.high20).toBe(101); expect(s.low20).toBe(99); expect(s.rangePositionPercent).toBe(50);
  });
});

describe("completed-bar return distribution", () => {
  it("uses 21 closes and 20 log returns with population deviation", () => {
    const data = candles();
    for (let i = 53; i <= 73; i++) {
      const close = (i - 53) % 2 === 0 ? 100 : 110;
      data[i] = { ...data[i]!, open: close, high: close + 1, low: close - 1, close };
    }
    data[52] = { ...data[52]!, open: 20, high: 21, low: 19, close: 20 };
    data[74] = { ...data[74]!, open: 900, high: 901, low: 899, close: 900 };
    const s = technicalSnapshot(data, "1h", now);
    expect(s.return20Percent).toBe(0);
    expect(s.logReturnVolatility20Percent).toBeCloseTo(Math.log(1.1) * 100, 10);
  });
  it("reports cumulative return and near-zero volatility for constant log growth", () => {
    const data = candles();
    for (let i = 53; i <= 73; i++) {
      const close = 100 * 1.02 ** (i - 53);
      data[i] = { ...data[i]!, open: close, high: close + 1, low: close - 1, close };
    }
    const s = technicalSnapshot(data, "1h", now);
    expect(s.return20Percent).toBeCloseTo((1.02 ** 20 - 1) * 100, 10);
    expect(s.logReturnVolatility20Percent).toBeCloseTo(0, 10);
  });
  it("returns zero volatility and return for flat closes", () => {
    const s = technicalSnapshot(candles(), "1h", now);
    expect(s.return20Percent).toBe(0); expect(s.logReturnVolatility20Percent).toBe(0);
  });
});

describe("history-length sensitivity", () => {
  it("compares independently seeded 50-bar EMA and RSI against the displayed history", () => {
    const data = candles();
    for (let i = 0; i < 24; i++) data[i] = { ...data[i]!, open: 200, high: 201, low: 199, close: 200 };
    // 74 completed bars: first 24 at 200, then 50 at 100. The forming bar is irrelevant.
    const s = technicalSnapshot(data, "1h", now);
    const longEma = 100 + 48 * (49 / 51) ** 24;
    expect(s.ema50).toBeCloseTo(longEma, 10);
    expect(s.rsi).toBe(0);
    expect(s.historySensitivity?.emaDifferencePercent).toBeCloseTo((100 - longEma) / longEma * 100, 10);
    expect(s.historySensitivity?.rsiDifferencePoints).toBe(50);
    data[74] = { ...data[74]!, open: 900, high: 901, low: 899, close: 900 };
    expect(technicalSnapshot(data, "1h", now).historySensitivity).toEqual(s.historySensitivity);
  });
  it("does not claim a comparison when only 50 completed bars exist", () => {
    expect(technicalSnapshot(candles().slice(-51), "1h", now).historySensitivity).toBeNull();
  });
  it("compares the latest 50 against no more than 100 completed bars", () => {
    const data = Array.from({length: 121}, (_, i) => ({time: now / 1000 - (120-i)*3600, open: i < 20 ? 200 : 100, high: i < 20 ? 201 : 101, low: i < 20 ? 199 : 99, close: i < 20 ? 200 : 100}));
    const s = technicalSnapshot(data, "1h", now);
    expect(s.bars).toBe(100); expect(s.historySensitivity?.emaDifferencePercent).toBeCloseTo(0, 10);
    expect(s.historySensitivity?.rsiDifferencePoints).toBe(0);
  });
});
