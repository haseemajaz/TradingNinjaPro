import { describe, expect, it } from "vitest";
import { calculateRisk, type RiskInputs } from "../ninja-risk.ts";
import { performance } from "../ninja-performance.ts";
import type { ClosedPosition } from "../services/schemas.ts";
import { realisedPathGeometry } from "../ninja-backtest-path.ts";
import {
  defaultWorkspace,
  IndicatorAlertSchema,
  newPlan,
  PriceAlertSchema,
  WorkspaceSchema,
  type IndicatorAlert,
  type PriceAlert,
} from "../ninja-workspace.ts";
import { createDemoAdapter } from "../adapter/demo.ts";
import {
  __clearAdapter,
  getAdapter,
  setAdapter,
} from "../adapter/registry.ts";
import { chronologicalSplit, chronologicalSplitReport } from "../ninja-backtest-split.ts";
import type { SensitivitySnapshot } from "../ninja-backtest-sensitivity.ts";

/** v72 bundle B: eleven small reachable branches in mostly-covered
 *  pure files, each verified at its exact line before pricing. */

const riskBase: RiskInputs = {
  balance: 10000, riskPercent: 1, side: "long", entry: 100, stop: 98,
  target: 104, contractSize: 1, feeBps: 0, slippageBps: 0, leverage: 1,
};

describe("v72 risk short-target message", () => {
  it("tells a short the target must be below the entry", () => {
    expect(() =>
      calculateRisk({ ...riskBase, side: "short", stop: 102, target: 104 }),
    ).toThrow("For a short, the target must be positive and below the entry.");
  });
});

describe("v72 performance missing commission", () => {
  it("sums a missing commission as zero", () => {
    const row = {
      id: "1", accountId: "a", symbolName: "BTCUSD", side: "LONG",
      quantity: 1, entryPrice: 100, exitPrice: 110, realizedPnl: 10,
      swap: 0, openedAt: "2025-01-01T00:00:00Z",
      closedAt: "2025-01-01T00:00:00Z",
    } as unknown as ClosedPosition; // no commission key at all
    const result = performance([row], 100);
    expect(result.commission).toBe(0);
    expect(result.pnl).toBe(10);
  });
});

describe("v72 realised path geometry, flat single point", () => {
  it("draws a flat path at y=60 with step 0", () => {
    const g = realisedPathGeometry([0]);
    expect(g).toEqual({ path: "M 0 60", zeroY: 60, high: 0, low: 0 });
  });
});

const priceAlert = (): PriceAlert => ({
  id: "a", asset: "BTCUSD", direction: "above", threshold: 100,
  createdAt: "2025-01-01T00:00:00.000Z", firedAt: null, firedPrice: null,
});
const indicatorAlert = (): IndicatorAlert => ({
  id: "a", asset: "BTCUSD", timeframe: "1h", direction: "above",
  threshold: 70, createdAt: "2023-01-01T00:00:00.000Z",
  firedAt: null, firedValue: null, firedBar: null,
});

describe("v72 workspace alert trigger completeness", () => {
  it("accepts a price alert with a complete (unfired) trigger", () => {
    expect(PriceAlertSchema.safeParse(priceAlert()).success).toBe(true);
    expect(
      PriceAlertSchema.safeParse({
        ...priceAlert(),
        firedAt: "2025-01-01T00:00:00.000Z",
        firedPrice: 100,
      }).success,
    ).toBe(true);
  });

  it("accepts an indicator alert with all three fired fields set", () => {
    expect(
      IndicatorAlertSchema.safeParse({
        ...indicatorAlert(),
        firedAt: "2023-01-01T00:00:00.000Z",
        firedValue: 70,
        firedBar: 1700000000,
      }).success,
    ).toBe(true);
  });

  it("rejects an indicator alert missing only the fired bar", () => {
    const parsed = IndicatorAlertSchema.safeParse({
      ...indicatorAlert(),
      firedAt: "2023-01-01T00:00:00.000Z",
      firedValue: 70,
    });
    expect(parsed.success).toBe(false);
  });
});

describe("v72 workspace duplicate guards", () => {
  it("rejects duplicate strategy IDs", () => {
    const plan = { ...newPlan(), id: "p1" };
    const parsed = WorkspaceSchema.safeParse({
      ...defaultWorkspace(),
      plans: [plan, { ...plan }],
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects duplicate review closedIds", () => {
    const review = {
      closedId: "1", planId: "2", planName: "test", rules: ["r"],
      checked: [1], notes: "", updatedAt: "2025-01-01T00:00:00.000Z",
    };
    const parsed = WorkspaceSchema.safeParse({
      ...defaultWorkspace(),
      reviews: [review, { ...review }],
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects duplicate alert IDs", () => {
    const parsed = WorkspaceSchema.safeParse({
      ...defaultWorkspace(),
      alerts: [priceAlert(), { ...priceAlert() }],
    });
    expect(parsed.success).toBe(false);
  });
});

describe("v72 adapter restore no-op", () => {
  it("leaves a newer adapter in place when an old restore runs", () => {
    __clearAdapter();
    const first = createDemoAdapter();
    const second = createDemoAdapter();
    const restoreFirst = setAdapter(first);
    setAdapter(second);
    restoreFirst();
    expect(getAdapter()).toBe(second);
    __clearAdapter();
  });
});

describe("v72 backtest split report without a start index", () => {
  it("records mainEvaluationStartSignalIndex 0", () => {
    const snapshot: SensitivitySnapshot = {
      id: 1,
      bars: Array.from({ length: 80 }, (_, i) => ({
        time: 1700000000 + i * 3600,
        open: i < 19 ? 99 : 100 + i * 0.01,
        high: i < 19 ? 99.5 : 100.5 + i * 0.01,
        low: i < 19 ? 98.5 : 99.5 + i * 0.01,
        close: i < 19 ? 99 : 100 + i * 0.01,
        volume: 1,
      })),
      plan: {
        ...newPlan(),
        conditions: ["close-above-sma20"],
        stopPercent: 20,
        targetR: 2,
      },
      // No startSignalIndex key at all.
      config: { quantity: 1, feePercent: 0.1, slippagePercent: 0.05 },
    };
    const split = chronologicalSplit(snapshot);
    const report = chronologicalSplitReport(snapshot, split, {
      dataMode: "historical-demo-shifted",
      runAt: "2026-01-01T00:00:00.000Z",
      staleAtRun: true,
    });
    expect(report.context.mainEvaluationStartSignalIndex).toBe(0);
  });
});
