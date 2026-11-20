import { afterEach, describe, expect, it, vi } from "vitest";
import { createNinjaLiveAdapter, quoteIsFresh, validQuote } from "./ninja-live.ts";
import type { MarketEvent } from "./adapter/types.ts";

class FakeSocket {
  static instances: FakeSocket[] = [];
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((message: { data: string }) => void) | null = null;
  url: string;
  constructor(url: string) { this.url = url; FakeSocket.instances.push(this); }
  close() { this.onclose?.(); }
  tick(bid = "100", ask = "101", symbol = "BTCUSDT") {
    this.onmessage?.({ data: JSON.stringify({ data: { s: symbol, b: bid, a: ask } }) });
  }
}
afterEach(() => { vi.useRealTimers(); FakeSocket.instances = []; });
const setup = () => createNinjaLiveAdapter({ webSocketImpl: FakeSocket as unknown as typeof WebSocket });

describe("TradingNinjaPro live safeguards", () => {
  it("rejects invalid, crossed and non-positive quotes", () => {
    expect(validQuote(1, 2)).toBe(true);
    for (const [bid, ask] of [[0, 1], [2, 1], [NaN, 2], [1, Infinity], [-1, 2]]) {
      expect(validQuote(bid!, ask!)).toBe(false);
    }
  });
  it("expires quotes after 20 seconds and rejects future or missing timestamps", () => {
    expect(quoteIsFresh(100, 19999)).toBe(true);
    expect(quoteIsFresh(100, 20100)).toBe(false);
    expect(quoteIsFresh(undefined, 100)).toBe(false);
    expect(quoteIsFresh(101, 100)).toBe(false);
  });
  it("uses a public market-data-only WebSocket and ignores malformed frames", () => {
    vi.useFakeTimers();
    const live = setup();
    const ticks: MarketEvent[] = [];
    live.adapter.marketData.subscribe((e) => ticks.push(e));
    live.adapter.marketData.connect?.();
    const socket = FakeSocket.instances[0]!;
    expect(socket.url).toContain("wss://data-stream.binance.vision/stream");
    socket.onopen?.(); socket.tick("NaN", "1");
    expect(ticks).toHaveLength(0);
    socket.tick(); expect(ticks).toHaveLength(1);
    live.adapter.marketData.disconnect?.();
  });
  it("prevents disconnected paper orders before engine validation", async () => {
    const live = setup();
    await expect(live.adapter.trading!.placeOrder({ accountId: "missing", symbol: "BTCUSD", side: "BUY", type: "MARKET", quantity: 1 })).rejects.toThrow("fresh live quote");
  });
  it("reconnects after stale input and cancels reconnects on disconnect", () => {
    vi.useFakeTimers();
    const live = setup();
    const health: string[] = [];
    live.onHealth((s) => health.push(s));
    live.adapter.marketData.connect?.();
    const socket = FakeSocket.instances[0]!;
    socket.onopen?.(); socket.tick();
    expect(health).toContain("live");
    vi.advanceTimersByTime(25000);
    expect(health).toContain("stale");
    live.adapter.marketData.disconnect?.();
    const count = FakeSocket.instances.length;
    vi.advanceTimersByTime(60000);
    expect(FakeSocket.instances.length).toBe(count);
    expect(live.adapter.marketData.getConnectionState?.()).toBe("disconnected");
  });
  it("ignores late events from an old connection", () => {
    vi.useFakeTimers();
    const live = setup(); const handler = vi.fn();
    live.adapter.marketData.subscribe(handler);
    live.adapter.marketData.connect?.();
    const old = FakeSocket.instances[0]!;
    live.adapter.marketData.disconnect?.();
    live.adapter.marketData.connect?.();
    old.tick(); expect(handler).not.toHaveBeenCalled();
    live.adapter.marketData.disconnect?.();
  });
  it("honours candle pagination and uses only public historical endpoints", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => [[1000, "1", "3", "1", "2", "9"]] });
    const live = createNinjaLiveAdapter({ fetchImpl });
    const candles = await live.adapter.marketData.getCandles({ symbol: "BTCUSD", timeframe: "1m", toMs: 10000 });
    expect(candles).toHaveLength(1);
    expect(fetchImpl.mock.calls[0]![0]).toContain("https://data-api.binance.vision/api/v3/klines");
    expect(fetchImpl.mock.calls[0]![0]).toContain("endTime=9999");
  });
  it("rejects malformed candles rather than silently dropping them", async () => {
    for (const bad of [[2000, "NaN", "3", "1", "2", "9"], [2000, "1", "3", "1", "2", ""], [2000, "1", "3", "1", "2", null], [2001, "1", "3", "1", "2", "9"], [2000, "1", "0.5", "1", "2", "9"], null]) {
      const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => [[1000, "1", "3", "1", "2", "9"], bad] });
      const live = createNinjaLiveAdapter({ fetchImpl });
      await expect(live.adapter.marketData.getCandles({ symbol: "BTCUSD", timeframe: "1h" })).rejects.toThrow(/candle/);
    }
  });
  it("requires a new per-pair quote after reconnect, even when another pair is active", async () => {
    vi.useFakeTimers(); vi.setSystemTime(1_800_000_000_000);
    const live = setup(); live.adapter.marketData.connect?.(); const first = FakeSocket.instances[0]!;
    first.onopen?.(); first.tick();
    expect(live.getSymbolStatus("BTCUSD")).toBe("fresh");
    first.close(); expect(live.getSymbolStatus("BTCUSD")).toBe("reconnecting");
    vi.advanceTimersByTime(1600); const second = FakeSocket.instances[1]!; second.onopen?.(); second.tick("200", "201", "ETHUSDT");
    expect(live.getSymbolStatus("ETHUSD")).toBe("fresh"); expect(live.getSymbolStatus("BTCUSD")).toBe("waiting");
    await expect(live.adapter.trading!.placeOrder({ accountId: "missing", symbol: "BTCUSD", side: "BUY", type: "MARKET", quantity: 0 })).rejects.toThrow(/fresh live quote/);
    first.tick(); expect(live.getSymbolStatus("BTCUSD")).toBe("waiting");
    second.tick(); expect(live.getSymbolStatus("BTCUSD")).toBe("fresh");
    await expect(live.adapter.trading!.placeOrder({ accountId: "missing", symbol: "BTCUSD", side: "BUY", type: "MARKET", quantity: 0 })).rejects.not.toThrow(/fresh live quote/);
    live.adapter.marketData.disconnect?.(); expect(live.getSymbolStatus("BTCUSD")).toBe("offline");
  });
  it("marks a silent pair stale even if another pair keeps the stream active", () => {
    vi.useFakeTimers(); vi.setSystemTime(1_800_000_000_000);
    const live = setup(); live.adapter.marketData.connect?.(); const socket = FakeSocket.instances[0]!; socket.onopen?.(); socket.tick();
    vi.advanceTimersByTime(19000); socket.tick("200", "201", "ETHUSDT"); vi.advanceTimersByTime(1500);
    expect(live.getSymbolStatus("BTCUSD")).toBe("stale"); expect(live.getSymbolStatus("ETHUSD")).toBe("fresh");
    live.adapter.marketData.disconnect?.();
  });
  it("invalidates pair quotes immediately on socket error", () => {
    vi.useFakeTimers(); const live = setup(); live.adapter.marketData.connect?.(); const socket = FakeSocket.instances[0]!;
    socket.onopen?.(); socket.tick(); expect(live.getSymbolStatus("BTCUSD")).toBe("fresh");
    socket.onerror?.(); expect(live.getSymbolStatus("BTCUSD")).toBe("reconnecting");
    socket.tick(); expect(live.getSymbolStatus("BTCUSD")).toBe("reconnecting"); live.adapter.marketData.disconnect?.();
  });
  it("surfaces restricted HTTP responses without demo fallback", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 451 });
    const live = createNinjaLiveAdapter({ fetchImpl });
    await expect(live.adapter.marketData.getCandles({ symbol: "BTCUSD", timeframe: "1m" })).rejects.toThrow("451");
  });
});

describe("live snapshot ordering", () => {
  it("prefers a fresh stream quote received while REST is in flight", async () => {
    let release!: (value: {ok: boolean; json: () => Promise<{bidPrice: string; askPrice: string}>}) => void;
    const fetchImpl = vi.fn(() => new Promise<{ok: boolean; json: () => Promise<{bidPrice: string; askPrice: string}>}>((resolve) => { release = resolve; })) as unknown as typeof fetch;
    const live = createNinjaLiveAdapter({ fetchImpl, webSocketImpl: FakeSocket as unknown as typeof WebSocket });
    live.adapter.marketData.connect?.(); const socket = FakeSocket.instances[0]!; socket.onopen?.();
    const pending = live.adapter.marketData.getQuote!("BTCUSD");
    socket.tick("200", "201");
    release({ ok: true, json: async () => ({ bidPrice: "100", askPrice: "101" }) });
    expect(await pending).toMatchObject({ symbol: "BTCUSD", bid: 200, ask: 201 });
    live.adapter.marketData.disconnect?.();
  });
  it("timestamps an unstreamed REST quote at request start, not response time", async () => {
    vi.useFakeTimers(); vi.setSystemTime(1800000000000);
    let release!: (value: {ok: boolean; json: () => Promise<{bidPrice: string; askPrice: string}>}) => void;
    const fetchImpl = vi.fn(() => new Promise<{ok: boolean; json: () => Promise<{bidPrice: string; askPrice: string}>}>((resolve) => { release = resolve; })) as unknown as typeof fetch;
    const live = createNinjaLiveAdapter({ fetchImpl }); const pending = live.adapter.marketData.getQuote!("BTCUSD");
    vi.advanceTimersByTime(5000); release({ ok: true, json: async () => ({ bidPrice: "100", askPrice: "101" }) });
    expect(await pending).toMatchObject({ bid: 100, ask: 101, timestamp: 1800000000000 });
  });
});
