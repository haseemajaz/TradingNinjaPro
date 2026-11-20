import { beforeEach, describe, expect, it } from "vitest";
import * as engine from "@/services/demo/engine";
import { __resetBus } from "@/services/demo/bus";

const SYMBOL = "BTCUSD";

function market(side: "BUY" | "SELL", quantity = 1, extra: Partial<engine.PlaceOrderArgs> = {}) {
  return engine.placeOrder({ accountId: "demo", symbol: SYMBOL, side, type: "MARKET", quantity, ...extra });
}

beforeEach(() => {
  engine.__resetForTests();
  __resetBus();
});

describe("v36 execution model — v1 stays the untouched baseline", () => {
  it("a reset account is v1: midpoint fills, zero commission, exact legacy P&L", () => {
    expect(engine.getExecutionModel().version).toBe(1);
    engine.mark(SYMBOL, 50_000);
    market("BUY");
    const pos = engine.getPositions()[0]!;
    expect(pos.entryPrice).toBe(50_000);
    expect(engine.getAccount().balance).toBe(100_000);
    engine.mark(SYMBOL, 51_000);
    engine.closePosition(pos.id);
    expect(engine.getAccount().balance).toBe(101_000);
    const closed = engine.getClosedPositions()[0]!;
    expect(closed.realizedPnl).toBe(1_000);
    expect(closed.commission).toBe(0);
  });

  it("v2 defaults are the approved ones: 10 bps / 5 bps / 100x / funding reserved at 0", () => {
    expect(engine.EXECUTION_MODEL_V2.commissionBps).toBe(10);
    expect(engine.EXECUTION_MODEL_V2.slippageBps).toBe(5);
    expect(engine.EXECUTION_MODEL_V2.fundingBpsPerDay).toBe(0);
    expect(engine.EXECUTION_MODEL_V2.leverageByAssetClass.CRYPTO).toBe(100);
  });
});

describe("v36 execution model — v2 fills after explicit opt-in", () => {
  beforeEach(() => engine.upgradeExecutionModel());

  it("market long pays slippage up and entry commission at fill time", () => {
    engine.mark(SYMBOL, 50_000);
    market("BUY");
    const pos = engine.getPositions()[0]!;
    expect(pos.entryPrice).toBeCloseTo(50_025, 4); // 50,000 x (1 + 5 bps)
    expect(pos.entryCommission).toBeCloseTo(50.02, 1); // 50,025 x 10 bps
    expect(pos.margin).toBeCloseTo(500.25, 2); // leverage still 100x
    expect(engine.getAccount().balance).toBeCloseTo(99_949.98, 1);
  });

  it("round trip: exit slips adversely, both commissions come out of realised P&L", () => {
    engine.mark(SYMBOL, 50_000);
    market("BUY");
    const pos = engine.getPositions()[0]!;
    engine.mark(SYMBOL, 51_000);
    engine.closePosition(pos.id);
    const closed = engine.getClosedPositions()[0]!;
    expect(closed.exitPrice).toBeCloseTo(50_974.5, 4); // sell slips down 5 bps
    // Gross price P&L 949.50 minus entry + exit commission (~101) = net.
    expect(closed.realizedPnl).toBeCloseTo(848.5, 1);
    expect(closed.commission).toBeCloseTo(101, 1);
    expect(949.5 - closed.commission).toBeCloseTo(closed.realizedPnl, 1);
    expect(engine.getFills()[0]!.commission).toBeCloseTo(50.97, 1); // exit fill only
    expect(engine.getAccount().balance).toBeCloseTo(100_848.5, 1);
    expect(engine.getClosedPositionsSummary().realizedPnl).toBeCloseTo(closed.realizedPnl, 2);
  });

  it("short fills slip the other way on entry and exit", () => {
    engine.mark(SYMBOL, 50_000);
    market("SELL");
    const pos = engine.getPositions()[0]!;
    expect(pos.entryPrice).toBeCloseTo(49_975, 4); // sell receives less
    engine.mark(SYMBOL, 49_000);
    engine.closePosition(pos.id);
    const closed = engine.getClosedPositions()[0]!;
    expect(closed.exitPrice).toBeCloseTo(49_024.5, 4); // buy-back pays more
    expect(closed.realizedPnl).toBeCloseTo(950.5 - closed.commission, 1);
    expect(closed.realizedPnl).toBeGreaterThan(800);
  });

  it("a triggered limit fills at its price plus slippage, never worse", () => {
    engine.mark(SYMBOL, 50_000);
    engine.placeOrder({ accountId: "demo", symbol: SYMBOL, side: "BUY", type: "LIMIT", quantity: 1, price: 49_000 });
    expect(engine.getPositions()).toHaveLength(0);
    engine.mark(SYMBOL, 49_000);
    const pos = engine.getPositions()[0]!;
    expect(pos.entryPrice).toBeCloseTo(49_024.5, 4);
    expect(pos.entryPrice).toBeLessThanOrEqual(49_000 * 1.0005 + 1e-9);
  });

  it("a triggered stop entry fills at the tick plus slippage", () => {
    engine.mark(SYMBOL, 50_000);
    engine.placeOrder({ accountId: "demo", symbol: SYMBOL, side: "BUY", type: "STOP", quantity: 1, stopPrice: 51_000 });
    engine.mark(SYMBOL, 51_000);
    expect(engine.getPositions()[0]!.entryPrice).toBeCloseTo(51_025.5, 4);
  });

  it("take-profit exits slip; stop-loss exits fill at the triggering tick with no added slippage", () => {
    engine.mark(SYMBOL, 50_000);
    market("BUY", 1, { takeProfit: 51_000 });
    engine.mark(SYMBOL, 51_000);
    expect(engine.getClosedPositions()[0]!.exitPrice).toBeCloseTo(50_974.5, 4);

    engine.__resetForTests();
    engine.upgradeExecutionModel();
    engine.mark(SYMBOL, 50_000);
    market("BUY", 1, { stopLoss: 49_000 });
    engine.mark(SYMBOL, 49_000);
    expect(engine.getClosedPositions()[0]!.exitPrice).toBe(49_000);
  });

  it("partial closes split the entry commission proportionally", () => {
    engine.mark(SYMBOL, 50_000);
    market("BUY", 2);
    const pos = engine.getPositions()[0]!;
    expect(pos.entryCommission).toBeCloseTo(100.05, 1);
    engine.mark(SYMBOL, 51_000);
    engine.closePosition(pos.id, 1);
    const closed = engine.getClosedPositions()[0]!;
    expect(closed.quantity).toBe(1);
    expect(closed.commission).toBeCloseTo(101, 0); // ~half the entry + exit commission
    expect(engine.getPositions()[0]!.entryCommission).toBeCloseTo(50.02, 0);
  });
});

describe("v36 execution model — migration never re-prices", () => {
  it("a v1 snapshot stamps the v1 model; upgrading afterwards leaves open positions untouched", () => {
    engine.mark(SYMBOL, 50_000);
    market("BUY");
    const snap = engine.exportPaperSnapshot();
    const { executionModel: _dropped, ...rest } = snap;
    const v1Snapshot = { ...rest, version: 1 as const };

    engine.__resetForTests();
    const parsed = engine.parsePaperSnapshot(v1Snapshot);
    expect(parsed.executionModel.version).toBe(1);
    expect(parsed.executionModel.commissionBps).toBe(0);
    engine.restorePaperSnapshot(parsed);
    expect(engine.getExecutionModel().version).toBe(1);
    const restored = engine.getPositions()[0]!;
    expect(restored.entryPrice).toBe(50_000);
    expect(restored.margin).toBe(500);

    engine.upgradeExecutionModel();
    const after = engine.getPositions()[0]!;
    expect(after.entryPrice).toBe(50_000); // not re-priced
    expect(after.margin).toBe(500);
    // …but the next fill is a v2 fill.
    engine.mark(SYMBOL, 50_000);
    market("BUY");
    const fresh = engine.getPositions().find((p) => p.id !== after.id)!;
    expect(fresh.entryPrice).toBeCloseTo(50_025, 4);
  });

  it("a v2 snapshot round-trips the model and entry commissions", () => {
    engine.upgradeExecutionModel();
    engine.mark(SYMBOL, 50_000);
    market("BUY");
    const snap = engine.exportPaperSnapshot();
    expect(snap.version).toBe(2);
    expect(snap.executionModel.version).toBe(2);
    engine.__resetForTests();
    expect(engine.getExecutionModel().version).toBe(1);
    engine.restorePaperSnapshot(snap);
    expect(engine.getExecutionModel().version).toBe(2);
    expect(engine.getPositions()[0]!.entryCommission).toBeCloseTo(50.02, 1);
  });
});
