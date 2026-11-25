// v46 (F7): the render/async tests in this file run full backtests in jsdom and
// timed out at the 5s default under parallel load — they carry explicit 30s
// timeouts, the treatment the candles bundle test got in v42.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createDemoAdapter } from "./adapter/demo.ts";
import { NinjaBacktest } from "./NinjaBacktest.tsx";
import { NinjaBacktestSensitivity } from "./NinjaBacktestSensitivity.tsx";
import { higherCostScenario, sensitivityReport, type SensitivitySnapshot } from "./ninja-backtest-sensitivity.ts";
import { runBacktest, summarizeBacktest } from "./ninja-backtest.ts";
import { newPlan } from "./ninja-workspace.ts";
const bars = () => Array.from({ length: 35 }, (_,i) => ({ time: 1700000000 + i * 3600, open: i < 19 ? 99 : 100, high: i < 19 ? 99.5 : 100.5, low: i < 19 ? 98.5 : 99.5, close: i < 19 ? 99 : 100, volume: 1 }));
const snapshot = (): SensitivitySnapshot => ({ id: 1, bars: bars(), plan: { ...newPlan(), conditions: ["close-above-sma20"], stopPercent: 20, targetR: 2 }, config: { quantity: 1, feePercent: 0.1, slippagePercent: 0.05, startSignalIndex: 27 } });
describe("higher-cost historical sensitivity", () => {
  it("reruns the full engine on identical bars, plan, boundary and quantity without mutation", () => {
    const s = snapshot(), before = JSON.stringify(s);
    const result = higherCostScenario(s);
    expect(result.feePercent).toBe(0.2); expect(result.slippagePercent).toBe(0.1);
    expect(result.summary).toEqual(summarizeBacktest(runBacktest(s.bars, s.plan, { ...s.config, feePercent: 0.2, slippagePercent: 0.1 })));
    expect(JSON.stringify(s)).toBe(before);
    expect(result.summary.simulatedCloses).toBeGreaterThan(0);
    expect(result.summary.netPnl).not.toBe(summarizeBacktest(runBacktest(s.bars, s.plan, s.config)).netPnl);
  });
  it("can change trade sequencing rather than simply subtracting extra fees", () => {
    const s = snapshot(); s.plan.stopPercent = 1; s.plan.targetR = 1;
    s.config.slippagePercent = 0.5; s.config.feePercent = 0; s.config.startSignalIndex = 0;
    const base = runBacktest(s.bars, s.plan, s.config);
    const stressed = higherCostScenario(s);
    expect(stressed.summary.simulatedCloses).toBeGreaterThan(base.length);
    expect(stressed.summary).toEqual(summarizeBacktest(runBacktest(s.bars, s.plan, {...s.config, slippagePercent: 1})));
  });
  it("keeps zero at zero, applies the cap and handles no trades", () => {
    const s = snapshot(); s.config.feePercent = 0; s.config.slippagePercent = 0;
    expect(higherCostScenario(s).summary).toEqual(summarizeBacktest(runBacktest(s.bars, s.plan, s.config)));
    s.config.feePercent = 4; s.config.slippagePercent = 5;
    expect(higherCostScenario(s)).toMatchObject({ feePercent: 5, slippagePercent: 5 });
    s.plan.conditions = ["rsi-above-70"]; s.bars = s.bars.map(c => ({...c, open: 100, high: 101, low: 99, close: 100}));
    expect(higherCostScenario(s).summary).toMatchObject({ simulatedCloses: 0, winRate: null });
  });
  it("exports both exact runs and replay inputs without private planner notes", () => {
    const s = snapshot(); s.plan.notes = "private note"; s.plan.checked = ["private checklist"];
    const base = runBacktest(s.bars, s.plan, s.config), scenario = higherCostScenario(s);
    const report = sensitivityReport(s, base, scenario, { dataMode: "historical-demo-shifted", runAt: "2026-01-01T00:00:00.000Z", staleAtRun: true });
    const stored = JSON.parse(JSON.stringify(report));
    expect(stored.format).toBe("TradingNinjaPro.cost-comparison.v1");
    expect(stored.engine).toBe("TradingNinjaPro.backtest-engine.v1");
    expect(stored.context).toMatchObject({dataMode: "historical-demo-shifted", staleAtRun: true});
    expect(stored.original.trades).toEqual(base); expect(stored.higherCost.trades).toEqual(scenario.trades);
    expect(stored.original.summary).toEqual(summarizeBacktest(base));
    expect(stored.higherCost.summary).toEqual(scenario.summary);
    expect(runBacktest(stored.candles, {...s.plan, ...stored.plan}, stored.original.config)).toEqual(stored.original.trades);
    expect(runBacktest(stored.candles, {...s.plan, ...stored.plan}, stored.higherCost.config)).toEqual(stored.higherCost.trades);
    expect(JSON.stringify(stored)).not.toContain("private note"); expect(JSON.stringify(stored)).not.toContain("private checklist");
    report.candles[0]!.close = 123; report.higherCost.trades[0]!.pnl = 123;
    expect(s.bars[0]!.close).not.toBe(123); expect(scenario.trades[0]!.pnl).not.toBe(123);
  });
  it("explains unchanged scenarios and original-only exports", { timeout: 30_000 }, () => {
    const s = snapshot(); s.config.feePercent = 0; s.config.slippagePercent = 0;
    const baseline = summarizeBacktest(runBacktest(s.bars, s.plan, s.config));
    render(<NinjaBacktestSensitivity snapshot={s} baseline={baseline} baselineTrades={runBacktest(s.bars, s.plan, s.config)} context={{ dataMode: "test", runAt: "2026-01-01T00:00:00.000Z", staleAtRun: false }} />);
    const panel = screen.getByRole("region", {name: "Higher-cost scenario"});
    fireEvent.click(within(panel).getByRole("button", {name: "Compare higher costs"}));
    expect(panel).toHaveTextContent("Both assumptions are unchanged");
    expect(panel).toHaveTextContent("contain only the original run");
    expect(within(panel).getByRole("button", {name:"Download comparison (JSON)"})).toBeInTheDocument();
    expect(panel).toHaveTextContent("not a forecast"); cleanup();
  });
  it("uses a frozen run without fetching again and clears comparison on input change", { timeout: 30_000 }, async () => {
    const s = snapshot(), adapter = createDemoAdapter(); const fetch = vi.fn(async () => s.bars.map(c => ({ ...c, volume: c.volume ?? 0 }))); adapter.marketData.getCandles = fetch;
    render(<NinjaBacktest plans={[s.plan]} adapter={adapter} demo={false} />);
    fireEvent.change(screen.getByLabelText("Saved crypto plan"), {target:{value:s.plan.id}});
    fireEvent.click(screen.getByRole("button", {name:"Run backtest"}));
    const button = await screen.findByRole("button", {name:"Compare higher costs"});
    fireEvent.click(button); expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", {name:"Recalculate comparison"})).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Fee per fill (%)"), {target:{value:"0.3"}});
    expect(screen.queryByRole("region", {name:"Higher-cost scenario"})).toBeNull();
    fireEvent.click(screen.getByRole("button", {name:"Run backtest"}));
    expect(await screen.findByRole("button", {name:"Compare higher costs"})).toBeInTheDocument();
    expect(screen.queryByRole("button", {name:"Recalculate comparison"})).toBeNull(); cleanup();
  });
});
