import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyTickSnapshot, tickSnapshotVersion, useTradingStore } from "./services/store.tsx";

let frames: FrameRequestCallback[];
beforeEach(() => { frames = []; vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; }); useTradingStore.setState({ ticks: {} }); });
afterEach(() => { while (frames.length) frames.shift()!(0); vi.unstubAllGlobals(); });
const flush = () => { while (frames.length) frames.shift()!(0); };
const quote = (symbol = "BTCUSD", bid = 100, ask = 101, timestamp = 1000) => ({ symbol, bid, ask, timestamp });

describe("quote snapshot race guard", () => {
  it("refuses delayed snapshots after a newer tick even before the animation frame", () => {
    const version = tickSnapshotVersion("BTCUSD");
    useTradingStore.getState().updateTick("BTCUSD", 200, 201, 2000);
    expect(applyTickSnapshot("BTCUSD", quote(), version)).toBe(false); flush();
    expect(useTradingStore.getState().ticks.BTCUSD).toMatchObject({ bid: 200, ask: 201, timestamp: 2000 });
  });
  it("also invalidates a snapshot on a duplicate tick, even if deduplicated", () => {
    useTradingStore.getState().updateTick("BTCUSD", 200, 201, 2000); flush();
    const version = tickSnapshotVersion("BTCUSD");
    useTradingStore.getState().updateTick("BTCUSD", 200, 201, 2000);
    expect(applyTickSnapshot("BTCUSD", quote(), version)).toBe(false);
  });
  it("accepts a valid snapshot when only a different symbol ticks", () => {
    const version = tickSnapshotVersion("BTCUSD");
    useTradingStore.getState().updateTick("ETHUSD", 300, 301, 2000);
    expect(applyTickSnapshot("BTCUSD", quote(), version)).toBe(true); flush();
    expect(useTradingStore.getState().ticks.BTCUSD).toMatchObject({ bid: 100, ask: 101 });
  });
  it("rejects zero, crossed, nonfinite or wrong-symbol snapshots", () => {
    const version = tickSnapshotVersion("BTCUSD");
    for (const bad of [quote("BTCUSD", 0, 0), quote("BTCUSD", 2, 1), quote("BTCUSD", NaN, 1), quote("ETHUSD"), quote("BTCUSD", 1, 2, 0), quote("BTCUSD", 1, 2, NaN)]) expect(applyTickSnapshot("BTCUSD", bad, version)).toBe(false);
  });
  it("does not prevent replay ticks from moving backward in time", () => {
    useTradingStore.getState().updateTick("BTCUSD", 200, 201, 2000); flush();
    useTradingStore.getState().updateTick("BTCUSD", 100, 101, 1000); flush();
    expect(useTradingStore.getState().ticks.BTCUSD).toMatchObject({ bid: 100, timestamp: 1000 });
  });
});
