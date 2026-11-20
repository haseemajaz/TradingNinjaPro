import { beforeEach, describe, expect, it, vi } from "vitest";
import * as engine from "@/services/demo/engine";
import { __resetBus, DEMO_CHANNELS, subscribeChannel } from "@/services/demo/bus";
import { parseBackup } from "@/ninja-session";
import { defaultWorkspace } from "@/ninja-workspace";
import { computePaperMark } from "@/lib/livePnl";

beforeEach(() => { engine.__resetForTests(); __resetBus(); engine.mark("BTCUSD", 100); });
const place = (type: "LIMIT" | "STOP", price: number, side: "BUY" | "SELL" = "BUY") =>
  engine.placeOrder({ accountId: "demo", symbol: "BTCUSD", side, type, quantity: 0.1, ...(type === "LIMIT" ? { price } : { stopPrice: price }) });
const backup = () => parseBackup({ format: "TradingNinjaPro.local.v2", mode: "demo", savedAt: new Date().toISOString(), account: engine.exportPaperSnapshot(), workspace: defaultWorkspace(), journal: [] }, "demo");

describe("paper order integrity regressions", () => {
  it.each(["LIMIT", "STOP"] as const)("rejects %s prices that round to zero without damaging backups", type => {
    const before = engine.exportPaperSnapshot(); const listener = vi.fn(); const unsubscribe = subscribeChannel(DEMO_CHANNELS.orders, listener);
    expect(() => place(type, 0.001, "SELL")).toThrow(/tick/);
    expect(engine.exportPaperSnapshot()).toEqual(before); expect(listener).not.toHaveBeenCalled();
    expect(() => backup()).not.toThrow(); unsubscribe();
  });
  it.each(["LIMIT", "STOP"] as const)("rejects rounded-zero %s modifications atomically", type => {
    const order = place(type, type === "LIMIT" ? 90 : 110);
    const before = engine.exportPaperSnapshot(); const listener = vi.fn(); const unsub = subscribeChannel(DEMO_CHANNELS.orders, listener);
    expect(() => engine.modifyOrder(order.id, { quantity: 0.2, ...(type === "LIMIT" ? { price: 0.001 } : { stopPrice: 0.001 }) })).toThrow(/tick/);
    expect(engine.exportPaperSnapshot()).toEqual(before); expect(listener).not.toHaveBeenCalled();
    expect(() => backup()).not.toThrow(); unsub();
  });
  it("does not change quantity, price, protection or emit events after a rejected edit", () => {
    const order = place("LIMIT", 90); const before = engine.exportPaperSnapshot();
    const listener = vi.fn(); const unsub = subscribeChannel(DEMO_CHANNELS.orders, listener);
    expect(() => engine.modifyOrder(order.id, { price: 91, quantity: 0.2, takeProfit: 80 })).toThrow(/Take-profit/);
    expect(engine.exportPaperSnapshot()).toEqual(before); expect(listener).not.toHaveBeenCalled(); unsub();
  });
  it("edits stop orders with the right field and rejects marketable stops", () => {
    const order = place("STOP", 110); expect(engine.modifyOrder(order.id, { stopPrice: 120 }).stopPrice).toBe(120);
    expect(() => engine.modifyOrder(order.id, { price: 130 })).toThrow(/limit order/);
    expect(() => engine.modifyOrder(order.id, { stopPrice: 90 })).toThrow(/above/);
    engine.mark("BTCUSD", 119); expect(engine.getOrders()[0]?.status).toBe("PENDING");
    engine.mark("BTCUSD", 125); expect(engine.getOrders()[0]).toMatchObject({ status: "FILLED", avgFillPrice: 125 });
  });
  it("preserves canceled orders through backup and they never fill on the next tick", () => {
    const order = place("LIMIT", 90); engine.cancelOrder(order.id); const saved = backup();
    engine.mark("BTCUSD", 80); expect(engine.getPositions()).toHaveLength(0);
    engine.restorePaperSnapshot(saved.account); engine.mark("BTCUSD", 80);
    expect(engine.getOrders()[0]?.status).toBe("CANCELED"); expect(engine.getPositions()).toHaveLength(0);
    expect(() => backup()).not.toThrow();
  });
  it("marks long and short positions at the same midpoint as the engine", () => {
    const longOrder = engine.placeOrder({ accountId: "demo", symbol: "BTCUSD", side: "BUY", type: "MARKET", quantity: 1 });
    expect(longOrder.avgFillPrice).toBe(100); const long = engine.getPositions()[0]!;
    const tick = { bid: 103, ask: 107, timestamp: Date.now() }; engine.mark("BTCUSD", 105);
    expect(computePaperMark(long, tick)).toMatchObject({ currentPrice: 105, unrealizedPnl: engine.getPositions()[0]!.unrealizedPnl });
    expect(computePaperMark({ ...long, side: "SHORT" }, tick).unrealizedPnl).toBe(-5);
  });
});
