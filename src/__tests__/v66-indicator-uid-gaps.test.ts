import { afterEach, describe, expect, it, vi } from "vitest";
import { macd, stochastic, vwap, type CandleData } from "@/lib/indicators";
import { uid } from "@/lib/uid";

/** v66 bundle B: cover the four reachable untested branches in
 *  src/lib/indicators.ts and src/lib/uid.ts. */

function closes(values: number[]): CandleData[] {
  return values.map((close, i) => ({
    time: 1000 + i * 60,
    open: close,
    high: close + 1,
    low: close - 1,
    close,
    volume: 10,
  }));
}

describe("indicator gaps (v66)", () => {
  it("macd returns an empty signal line when the MACD line is shorter than the signal period", () => {
    const series = Array.from({ length: 30 }, (_, i) => 100 + Math.sin(i / 3) * 5);
    const { macd: line, signal, histogram } = macd(closes(series), 12, 26, 9);
    expect(line.length).toBeGreaterThan(0);
    expect(line.length).toBeLessThan(9);
    expect(signal).toEqual([]);
    expect(histogram).toEqual([]);
  });

  it("stochastic computes the %D line once there are enough points", () => {
    const series = Array.from({ length: 20 }, (_, i) => 10 + i);
    const { k, d } = stochastic(closes(series), 14, 3);
    expect(k.length).toBe(7);
    expect(d.length).toBe(5);
    const expectedFirst = (k[0]!.value + k[1]!.value + k[2]!.value) / 3;
    expect(d[0]?.value).toBeCloseTo(expectedFirst, 10);
  });

  it("vwap treats an undefined volume as zero volume", () => {
    const candles: CandleData[] = [
      { time: 1, open: 9, high: 12, low: 6, close: 9, volume: undefined },
    ];
    const [point] = vwap(candles);
    expect(point?.value).toBeCloseTo(9, 10);
    expect(Number.isFinite(point!.value)).toBe(true);
  });
});

describe("uid fallback (v66)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("falls back to Math.random when neither randomUUID nor getRandomValues exists", () => {
    vi.stubGlobal("crypto", {
      randomUUID: () => {
        throw new Error("randomUUID unavailable");
      },
    });
    expect(uid()).toMatch(/^id-[0-9a-z]+-[0-9a-z]{8}$/);
  });
});
