import { afterEach, describe, expect, it, vi } from "vitest";
import { getHistory, getSeedPrice, getTickPrices, loadSeries, primeTickPrices } from "./candles.ts";
import { DEMO_CHANNELS, subscribeChannel } from "./bus.ts";
import { isDemoFeedRunning, startDemoFeed, stopDemoFeed } from "./feed.ts";

afterEach(() => {
  stopDemoFeed();
  vi.useRealTimers();
});

describe("demo history fallbacks", () => {
  it("resolves an empty series for a missing bundle and for missing history", async () => {
    expect(await loadSeries("NOPE", "1h")).toEqual([]);
    expect(await getHistory("NOPE", "1h")).toEqual([]);
    expect(getTickPrices("NOPE")).toEqual([]);
    expect(getSeedPrice("NOPE")).toBe(0);
  });

  it("shares one in-flight load between concurrent callers", async () => {
    const first = loadSeries("ETHUSD", "1h");
    const second = loadSeries("ETHUSD", "1h");
    expect(second).toBe(first);
    expect((await first).length).toBeGreaterThan(30);
    expect(await second).toBe(await first);
  });

  it("narrows history by a from-only range and seeds a real price once primed", async () => {
    // History is time-shifted so the last bar is the current period:
    // take the bounds from the shifted series, not the raw bundle.
    const all = await getHistory("BTCUSD", "1h");
    expect(all.length).toBeGreaterThan(30);
    const fromMs = all.at(-10)!.time * 1000;
    const narrowed = await getHistory("BTCUSD", "1h", undefined, { fromMs });
    expect(narrowed).toHaveLength(10);
    expect(narrowed.every((b) => b.time * 1000 >= fromMs)).toBe(true);
    const toMs = all.at(-10)!.time * 1000;
    const capped = await getHistory("BTCUSD", "1h", undefined, { toMs });
    expect(capped).toHaveLength(all.length - 10);
    expect(capped.every((b) => b.time * 1000 < toMs)).toBe(true);

    await primeTickPrices(["BTCUSD"]);
    expect(getTickPrices("BTCUSD").length).toBe(1000);
    expect(getSeedPrice("BTCUSD")).toBeGreaterThan(0);
  });
});

describe("demo feed replay", () => {
  it("stopping an idle feed is a no-op and it reports not running", () => {
    expect(isDemoFeedRunning()).toBe(false);
    stopDemoFeed();
    expect(isDemoFeedRunning()).toBe(false);
  });

  it("stopping while the series are still loading never starts the feed", async () => {
    startDemoFeed();
    stopDemoFeed();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(isDemoFeedRunning()).toBe(false);
  });

  it("runs after the prime and seeds one tick per symbol", async () => {
    const seen = new Set<string>();
    const unsub = subscribeChannel(DEMO_CHANNELS.ticks, (event) => {
      const e = event as { symbol?: string };
      if (e.symbol) seen.add(e.symbol);
    });
    try {
      startDemoFeed();
      await vi.waitFor(() => expect(isDemoFeedRunning()).toBe(true), { timeout: 10_000 });
      // The seed pass emits exactly one tick per demo symbol; later
      // interval ticks only repeat the same six symbols.
      expect(seen).toEqual(new Set(["ADAUSD", "BNBUSD", "BTCUSD", "ETHUSD", "SOLUSD", "XRPUSD"]));
    } finally {
      unsub();
    }
  });

  it("ping-pongs at the oldest bar and replays forward again", async () => {
    // Prime with real timers first so the feed's own prime resolves
    // from cache; then fake timers make the 1,000-tick walk exact.
    await primeTickPrices(["BTCUSD", "ETHUSD", "SOLUSD", "BNBUSD", "XRPUSD", "ADAUSD"]);
    vi.useFakeTimers();
    const prices: number[] = [];
    const unsub = subscribeChannel(DEMO_CHANNELS.ticks, (event) => {
      const e = event as { symbol?: string; bid?: number; ask?: number };
      if (e.symbol === "BTCUSD" && typeof e.bid === "number" && typeof e.ask === "number") {
        prices.push((e.bid + e.ask) / 2);
      }
    });
    try {
      startDemoFeed();
      await vi.advanceTimersByTimeAsync(0);
      expect(isDemoFeedRunning()).toBe(true);
      const series = getTickPrices("BTCUSD");
      expect(series.length).toBe(1000);
      // One seed tick (newest close) plus exactly 1,000 interval ticks:
      // the cursor walks from the newest close (index 999) down to the
      // oldest (index 0), then the next tick flips the direction.
      await vi.advanceTimersByTimeAsync(1000 * 600);
      expect(prices).toHaveLength(1001);
      const expected = [...series].reverse();
      expect(prices.slice(0, 1000)).toEqual(expected);
      // The tick after the oldest bar replays the second-oldest close.
      expect(prices[1000]).toBe(series[1]);
    } finally {
      unsub();
      stopDemoFeed();
    }
  });
});
