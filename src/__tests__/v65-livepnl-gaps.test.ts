import { describe, expect, it } from "vitest";
import { computeLivePnl, computeLivePrice, computePaperMark, type LiveTick } from "@/lib/livePnl";
import type { Position } from "@/services/schemas";

/** v65 bundle B: cover the six untested branches in src/lib/livePnl.ts. */

function position(overrides: Partial<Position> = {}): Position {
  return {
    id: "p1",
    accountId: "a1",
    symbolName: "BTCUSD",
    side: "LONG",
    quantity: 1,
    entryPrice: 100,
    currentPrice: 100,
    unrealizedPnl: 0,
    margin: 1,
    contractSize: 1,
    openedAt: new Date().toISOString(),
    takeProfit: null,
    stopLoss: null,
    ...overrides,
  } as Position;
}

const tick = (bid: number, ask = bid): LiveTick => ({ bid, ask, timestamp: Date.now() });

describe("livePnl gaps (v65)", () => {
  it("computeLivePnl falls back to entryPrice when currentPrice is undefined", () => {
    const p = position({ currentPrice: undefined, unrealizedPnl: 0, quantity: 2 });
    expect(computeLivePnl(p, tick(105))).toBeCloseTo(10, 10);
  });

  it("computeLivePrice falls back to entryPrice when currentPrice is undefined", () => {
    expect(computeLivePrice(position({ currentPrice: undefined }))).toBe(100);
  });

  it("computePaperMark returns the snapshot without a tick", () => {
    expect(computePaperMark(position({ currentPrice: 110, unrealizedPnl: 10 }))).toEqual({
      currentPrice: 110,
      unrealizedPnl: 10,
    });
    expect(computePaperMark(position({ currentPrice: undefined, unrealizedPnl: 5 }))).toEqual({
      currentPrice: 100,
      unrealizedPnl: 5,
    });
  });

  it("computePaperMark marks shorts on the midpoint with the right sign", () => {
    const p = position({ side: "SHORT", quantity: 2 });
    const flat = computePaperMark(p, tick(95, 105));
    expect(flat.currentPrice).toBe(100);
    expect(flat.unrealizedPnl).toBeCloseTo(0, 10); // (100 - 100) * 2 * -1 is -0
    expect(computePaperMark(p, tick(105, 115))).toEqual({ currentPrice: 110, unrealizedPnl: -20 });
  });

  it("computePaperMark defaults an undefined contract size to 1", () => {
    const p = position({ contractSize: undefined, quantity: 2 });
    expect(computePaperMark(p, tick(105))).toEqual({ currentPrice: 105, unrealizedPnl: 10 });
  });
});
