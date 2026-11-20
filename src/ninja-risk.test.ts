import { describe, expect, it } from "vitest";
import { calculateRisk, type RiskInputs } from "./ninja-risk.ts";
const base: RiskInputs = { balance: 10000, riskPercent: 1, side: "long", entry: 100, stop: 98, target: 104, contractSize: 1, feeBps: 0, slippageBps: 0, leverage: 1 };
describe("cost-aware risk scenarios", () => {
  it("computes unlevered long sizing and reward", () => { const r = calculateRisk(base); expect(r.units).toBe(50); expect(r.budget).toBe(100); expect(r.targetPnl).toBe(200); expect(r.rewardRisk).toBe(2); expect(r.margin).toBe(5000); });
  it("handles short direction, contract size, costs and margin", () => { const r = calculateRisk({ ...base, side: "short", stop: 102, target: 96, contractSize: 10, feeBps: 10, slippageBps: 20, leverage: 10 }); expect(r.entryFill).toBeCloseTo(99.8); expect(r.stopFill).toBeCloseTo(102.204); expect(r.lossPerUnit).toBeCloseTo(26.06004); expect(r.units).toBeCloseTo(100 / 26.06004); expect(r.margin).toBeCloseTo(r.units * 99.8); expect(r.rewardRisk).toBeGreaterThan(0); });
  it("reduces size as costs increase and reports a net losing target", () => { const r = calculateRisk({ ...base, target: 100.1, feeBps: 50, slippageBps: 50 }); expect(r.units).toBeLessThan(50); expect(r.targetPnl).toBeLessThan(0); });
  it("rejects wrong-side, missing and out-of-range inputs", () => { for (const x of [{ ...base, stop: 101 }, { ...base, side: "short" as const, stop: 99 }, { ...base, target: 95 }, { ...base, balance: NaN }, { ...base, feeBps: -1 }, { ...base, slippageBps: 1001 }, { ...base, leverage: 0 }, { ...base, contractSize: 0 }]) expect(() => calculateRisk(x)).toThrow(); });
});

describe("entered quantity check", () => {
  it("compares an exact quantity with risk and margin without altering the scenario", async () => {
    const { assessRiskQuantity } = await import("./ninja-risk.ts");
    const before = calculateRisk(base);
    const sized = assessRiskQuantity(base, 25);
    expect(sized.loss).toBe(50); expect(sized.margin).toBe(2500);
    expect(sized.withinRiskBudget).toBe(true); expect(sized.withinBalance).toBe(true);
    expect(calculateRisk(base)).toEqual(before);
    expect(assessRiskQuantity(base, 50).withinRiskBudget).toBe(true);
    expect(assessRiskQuantity(base, 50.0000000001).withinRiskBudget).toBe(false);
    const over = assessRiskQuantity(base, 101); expect(over.loss).toBe(202); expect(over.margin).toBe(10100); expect(over.withinRiskBudget).toBe(false); expect(over.withinBalance).toBe(false);
  });
  it("uses modeled adverse fills and fees for a short contract", async () => {
    const { assessRiskQuantity } = await import("./ninja-risk.ts");
    const x = { ...base, side: "short" as const, stop: 102, target: null, contractSize: 10, feeBps: 10, slippageBps: 20, leverage: 10 };
    const r = assessRiskQuantity(x, 2);
    expect(r.loss).toBeCloseTo(52.12008); expect(r.margin).toBeCloseTo(199.6);
    expect(r.withinRiskBudget).toBe(true); expect(r.withinBalance).toBe(true);
  });
  it("rejects invalid quantities and finite inputs that overflow or underflow results", async () => {
    const { assessRiskQuantity } = await import("./ninja-risk.ts");
    for (const q of [0, -1, NaN, Infinity, Number.MAX_VALUE]) expect(() => assessRiskQuantity(base, q)).toThrow();
    expect(() => assessRiskQuantity({ ...base, entry: 1e-10, stop: 5e-11, target: null }, Number.MIN_VALUE)).toThrow(/unsupported/);
    expect(() => calculateRisk({ ...base, balance: Number.MIN_VALUE, riskPercent: 0.01 })).toThrow(/unsupported/);
    expect(() => calculateRisk({ ...base, balance: 1e-300, riskPercent: 100, entry: 1e-300, stop: 5e-301, target: 1e12 })).toThrow(/unsupported/);
  });
});
