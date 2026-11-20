import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../services/api.ts";
import { setAdapter } from "../adapter/registry.ts";
import { createDemoAdapter } from "../adapter/demo.ts";
import * as engine from "../services/demo/engine.ts";
import { __resetBus, DEMO_CHANNELS, subscribeChannel } from "../services/demo/bus.ts";
import type { DrawingLine } from "../pages/trading/constants.ts";

let restore: (() => void) | undefined;
afterEach(() => { restore?.(); restore = undefined; });
beforeEach(() => { engine.__resetForTests(); __resetBus(); engine.mark("BTCUSD", 100); });
const drawing = (id: string) => ({ id }) as DrawingLine;

describe("v33 drawing persistence", () => {
  it("serializes concurrent saves, clear, and restoration even with synchronous storage", async () => {
    let value: string | null = "[]"; const adapter = createDemoAdapter();
    restore = setAdapter({ ...adapter, storage: { get: () => value, set: (_key, v) => { value = v; }, remove: () => { value = null; } } });
    await Promise.all([api.chartDrawings.save("BTCUSD", "1h", drawing("a")), api.chartDrawings.save("BTCUSD", "1h", drawing("b"))]);
    expect(JSON.parse(value!).map((d: DrawingLine) => d.id)).toEqual(["a", "b"]);
    const clear = api.chartDrawings.clear("BTCUSD");
    const restoreA = api.chartDrawings.save("BTCUSD", "1h", drawing("a"));
    const restoreB = api.chartDrawings.save("BTCUSD", "1h", drawing("b"));
    await Promise.all([clear, restoreA, restoreB]); expect(JSON.parse(value!).map((d: DrawingLine) => d.id)).toEqual(["a", "b"]);
    await Promise.all([api.chartDrawings.remove("a", "BTCUSD"), api.chartDrawings.save("BTCUSD", "1h", drawing("c"))]);
    expect(JSON.parse(value!).map((d: DrawingLine) => d.id)).toEqual(["b", "c"]);
  });
  it("reports failed writes, recovers the queue and preserves unreadable stored data", async () => {
    let value = "[]"; let fail = true; const adapter = createDemoAdapter();
    restore = setAdapter({ ...adapter, storage: { get: () => value, set: (_k, v) => { if (fail) throw Error("quota"); value = v; }, remove: () => {} } });
    await expect(api.chartDrawings.save("BTCUSD", "1h", drawing("a"))).rejects.toThrow("quota");
    fail = false; await expect(api.chartDrawings.save("BTCUSD", "1h", drawing("b"))).resolves.toEqual({saved: true});
    value = "{bad json"; await expect(api.chartDrawings.save("BTCUSD", "1h", drawing("c"))).rejects.toThrow(/unreadable/);
    expect(value).toBe("{bad json"); await expect(api.chartDrawings.clear("BTCUSD")).rejects.toThrow(/unreadable/); expect(value).toBe("{bad json");
  });
});

describe("v33 paper accounting", () => {
  it("emits remaining-quantity P&L immediately after a partial close", () => {
    engine.placeOrder({accountId:"demo",symbol:"BTCUSD",side:"BUY",type:"MARKET",quantity:1}); engine.mark("BTCUSD",110);
    const listener = vi.fn(); const stop = subscribeChannel(DEMO_CHANNELS.positions,listener);
    engine.closePosition(engine.getPositions()[0]!.id, 0.5);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({eventType:"PositionUpdated",quantity:0.5,unrealizedPnl:5}));
    expect(engine.getPositions()[0]?.unrealizedPnl).toBe(5); expect(engine.getAccount().equity).toBe(100010); stop();
  });
  it.each([["BUY", 110, 120, 130], ["SELL", 90, 80, 70]] as const)("handles %s stop entry beyond its target at the same midpoint", (side, stopPrice, takeProfit, gap) => {
    engine.placeOrder({accountId:"demo",symbol:"BTCUSD",side,type:"STOP",quantity:1,stopPrice,takeProfit}); engine.mark("BTCUSD",gap);
    expect(engine.getPositions()).toHaveLength(0); expect(engine.getClosedPositions()[0]).toMatchObject({entryPrice:gap,exitPrice:gap,realizedPnl:0});
  });
  it.each([["BUY", 110, 120], ["SELL", 90, 80]] as const)("grants %s target midpoint price improvement on a gap", (side,takeProfit,gap) => {
    engine.placeOrder({accountId:"demo",symbol:"BTCUSD",side,type:"MARKET",quantity:1,takeProfit}); engine.mark("BTCUSD",gap);
    expect(engine.getClosedPositions()[0]).toMatchObject({exitPrice:gap,realizedPnl:20});
  });
});
