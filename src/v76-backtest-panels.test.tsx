import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NinjaAlerts } from "./NinjaAlerts.tsx";
import { NinjaBacktestLedger } from "./NinjaBacktestLedger.tsx";
import { NinjaBacktestOrder } from "./NinjaBacktestOrder.tsx";
import { NinjaBacktestSensitivity } from "./NinjaBacktestSensitivity.tsx";
import { NinjaBacktestSplit } from "./NinjaBacktestSplit.tsx";
import { runBacktest, summarizeBacktest, type BacktestTrade } from "./ninja-backtest.ts";
import type { SensitivitySnapshot } from "./ninja-backtest-sensitivity.ts";
import { newPlan, type PriceAlert, type Workspace } from "./ninja-workspace.ts";

const context = {
  dataMode: "historical-demo-shifted",
  runAt: "2026-01-01T00:00:00.000Z",
  staleAtRun: true,
};

const makeSnapshot = (count = 80): SensitivitySnapshot => ({
  id: 1,
  bars: Array.from({ length: count }, (_, i) => ({
    time: 1700000000 + i * 3600,
    open: i < 19 ? 99 : 100 + i * 0.01,
    high: i < 19 ? 99.5 : 100.5 + i * 0.01,
    low: i < 19 ? 98.5 : 99.5 + i * 0.01,
    close: i < 19 ? 99 : 100 + i * 0.01,
    volume: 1,
  })),
  plan: { ...newPlan(), conditions: ["close-above-sma20"], stopPercent: 20, targetR: 2 },
  config: { quantity: 1, feePercent: 0.1, slippagePercent: 0.05, startSignalIndex: 60 },
});

const trade = (over: Partial<BacktestTrade>): BacktestTrade =>
  ({
    entryTime: 1700000000,
    exitTime: 1700000000,
    entry: 100,
    exit: 100,
    fees: 0,
    pnl: 0,
    reason: "end",
    bothLevelsTouched: false,
    openBeyondStop: false,
    ...over,
  }) as BacktestTrade;

const alert = (over: Partial<PriceAlert>): PriceAlert =>
  ({
    id: "a1",
    asset: "BTCUSD",
    direction: "above",
    threshold: 95000,
    createdAt: "2026-12-18T00:00:00.000Z",
    firedAt: null,
    firedPrice: null,
    ...over,
  }) as PriceAlert;

describe("backtest ledger", () => {
  it("reads a single same-bar close as one bar and one close", () => {
    render(<NinjaBacktestLedger trades={[trade({})]} demo={false} timeframe="1h" />);
    expect(screen.getByText("Median span").parentElement).toHaveTextContent("1 bar");
    expect(screen.getByText("Median span").parentElement).toHaveTextContent("1 close");
    cleanup();
  });

  it("shows Unavailable for a trade whose exit precedes its entry", () => {
    render(
      <NinjaBacktestLedger
        trades={[trade({ entryTime: 1700003600, exitTime: 1700000000 })]}
        demo={false}
        timeframe="1h"
      />,
    );
    expect(screen.getByText("Bar-span summary unavailable because a trade has invalid or mismatched bar times.")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Unavailable")).toBeInTheDocument();
    cleanup();
  });
});

describe("backtest order comparison", () => {
  it("renders tiny and normal money side by side", () => {
    const s = makeSnapshot();
    const trades = runBacktest(s.bars, s.plan, { ...s.config, startSignalIndex: 0 });
    const baseline = { ...summarizeBacktest(trades), netPnl: 0.005 };
    render(<NinjaBacktestOrder snapshot={s} baseline={baseline} baselineTrades={trades} />);
    fireEvent.click(screen.getByRole("button", { name: "Compare exit ordering" }));
    expect(screen.getByText("Win rate").parentElement).toBeInTheDocument();
    expect(screen.getAllByText("0.005 USDT").length).toBeGreaterThan(0);
    cleanup();
  });

  it("shows an actionable error when the sample is too small to compare", () => {
    const s = makeSnapshot(10);
    const trades: BacktestTrade[] = [];
    const baseline = summarizeBacktest(trades);
    render(<NinjaBacktestOrder snapshot={s} baseline={baseline} baselineTrades={trades} />);
    fireEvent.click(screen.getByRole("button", { name: "Compare exit ordering" }));
    expect(screen.getByRole("status").textContent).toMatch(/30/);
    cleanup();
  });
});

describe("price alerts panel", () => {
  it("refuses an empty price and refuses past the 100-alert cap", () => {
    const onUpdate = vi.fn(() => true);
    render(
      <NinjaAlerts workspace={{ alerts: [] } as unknown as Workspace} onUpdate={onUpdate} demo />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Add alert" }));
    expect(screen.getByRole("status")).toHaveTextContent("Enter a positive price up to 1 trillion.");
    cleanup();

    const hundred = Array.from({ length: 100 }, (_, i) => alert({ id: `a${i}` }));
    render(
      <NinjaAlerts workspace={{ alerts: hundred } as unknown as Workspace} onUpdate={onUpdate} demo />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Add alert" }));
    expect(screen.getByRole("status")).toHaveTextContent("Up to 100 alerts can be saved.");
    cleanup();
  });

  it("shows a fired alert as Triggered with its observed time", () => {
    const fired = alert({
      firedAt: "2026-12-18T12:00:00.000Z",
      firedPrice: 96000,
    });
    render(
      <NinjaAlerts
        workspace={{ alerts: [fired] } as unknown as Workspace}
        onUpdate={() => true}
        demo
      />,
    );
    // Overview label, filter option, and the alert's own state.
    expect(screen.getAllByText("Triggered").length).toBe(3);
    // The footnote also contains the word Observed; match the dated line itself.
    expect(screen.getByText(/Observed 12\/18\/2026/)).toBeInTheDocument();
    cleanup();
  });
});

describe("backtest split panel", () => {
  it("renders a tiny early gain in six decimals and no demo-date suffix in live mode", () => {
    const s = makeSnapshot();
    // Zero costs, and the early period's last bar closes a fraction above the entry
    // (entry is bar 20's open, 100.2; a 100.208 close leaves a 0.008 gain).
    s.config.feePercent = 0;
    s.config.slippagePercent = 0;
    s.bars[59] = { ...s.bars[59]!, open: 100.59, high: 100.59, low: 100.2, close: 100.208 };
    render(
      <NinjaBacktestSplit
        snapshot={s}
        context={{ dataMode: "live", runAt: context.runAt, staleAtRun: false }}
      />,
    );
    const panel = screen.getByRole("region", { name: "Compare earlier and recent periods" });
    fireEvent.click(within(panel).getByRole("button", { name: "Compare periods" }));
    expect(within(panel).getByRole("region", { name: "Earlier period" })).toHaveTextContent(
      "0.008 USDT",
    );
    expect(panel).not.toHaveTextContent("shifted demo dates");
    cleanup();
  });
});

describe("backtest sensitivity panel", () => {
  it("renders a tiny net P&L, a null win rate, and the unchanged-assumptions note", () => {
    const s = makeSnapshot();
    s.config.feePercent = 0;
    s.config.slippagePercent = 0;
    const trades = runBacktest(s.bars, s.plan, { ...s.config, startSignalIndex: 0 });
    const baseline = { ...summarizeBacktest(trades), netPnl: 0.005, winRate: null };
    render(
      <NinjaBacktestSensitivity
        snapshot={s}
        baseline={baseline}
        baselineTrades={trades}
        context={context}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Compare higher costs" }));
    expect(screen.getAllByText("0.005 USDT").length).toBeGreaterThan(0);
    expect(screen.getByText("Win rate").parentElement).toHaveTextContent("—");
    expect(screen.getByText(/Both assumptions are unchanged/)).toBeInTheDocument();
    cleanup();
  });
});
