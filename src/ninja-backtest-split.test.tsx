// v46 (F7): the render/async tests in this file run full backtests in jsdom and
// timed out at the 5s default under parallel load — they carry explicit 30s
// timeouts, the treatment the candles bundle test got in v42.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createDemoAdapter } from "./adapter/demo.ts";
import { NinjaBacktest } from "./NinjaBacktest.tsx";
import { NinjaBacktestSplit } from "./NinjaBacktestSplit.tsx";
import { chronologicalSplit, chronologicalSplitReport } from "./ninja-backtest-split.ts";
import { runBacktest, summarizeBacktest } from "./ninja-backtest.ts";
import type { SensitivitySnapshot } from "./ninja-backtest-sensitivity.ts";
import { newPlan } from "./ninja-workspace.ts";
import * as workspace from "./ninja-workspace.ts";

const context = { dataMode: "historical-demo-shifted", runAt: "2026-01-01T00:00:00.000Z", staleAtRun: true };
const makeSnapshot = (count = 80): SensitivitySnapshot => ({ id: 1, bars: Array.from({length:count}, (_, i) => ({time:1700000000 + i * 3600, open:i < 19 ? 99 : 100 + i * 0.01, high:i < 19 ? 99.5 : 100.5 + i * 0.01, low:i < 19 ? 98.5 : 99.5 + i * 0.01, close:i < 19 ? 99 : 100 + i * 0.01, volume:1})), plan: {...newPlan(), conditions:["close-above-sma20"], stopPercent:20, targetR:2}, config:{quantity:1, feePercent:0.1, slippagePercent:0.05, startSignalIndex:60} });

describe("chronological period review", () => {
  it("splits 75/25 and exactly reruns each engine with its boundary", () => {
    const s = makeSnapshot(81), before = JSON.stringify(s), result = chronologicalSplit(s);
    expect(result.boundary).toBe(60); expect(result.early.count).toBe(60); expect(result.recent.count).toBe(21);
    expect(result.early.trades).toEqual(runBacktest(s.bars.slice(0,60), s.plan, {...s.config, startSignalIndex:0}));
    expect(result.recent.trades).toEqual(runBacktest(s.bars, s.plan, {...s.config, startSignalIndex:60}));
    expect(result.early.summary).toEqual(summarizeBacktest(result.early.trades));
    expect(result.recent.summary).toEqual(summarizeBacktest(result.recent.trades));
    expect(result.early.last).toBe(s.bars[59]!.time); expect(result.recent.first).toBe(s.bars[60]!.time);
    expect(JSON.stringify(s)).toBe(before);
  });
  it("uses no later bars in the early run and resets the position at the boundary", () => {
    const s = makeSnapshot(), original = chronologicalSplit(s);
    expect(original.early.trades).toHaveLength(1); expect(original.early.trades[0]!.reason).toBe("end");
    expect(original.early.trades[0]!.exitTime).toBe(s.bars[59]!.time);
    expect(original.recent.trades[0]!.entryTime).toBe(s.bars[61]!.time);
    const changed = {...s, bars:s.bars.map((b,i) => i >= 60 ? {...b, open:105, high:106, low:104, close:105} : {...b})};
    expect(chronologicalSplit(changed).early).toEqual(original.early);
    expect(original.recent.trades.every(t => t.entryTime > original.recent.first)).toBe(true);
    const whole = runBacktest(s.bars, s.plan, {...s.config, startSignalIndex:0});
    expect(whole).toHaveLength(1); expect(whole[0]!.exitTime).toBe(s.bars[79]!.time);
    expect(original.early.trades.length + original.recent.trades.length).not.toBe(whole.length);
  });
  it("requires 40 bars and handles no trades and unavailable win rate", () => {
    expect(() => chronologicalSplit(makeSnapshot(39))).toThrow(/At least 40/);
    const s = makeSnapshot(40); s.plan.conditions = ["rsi-above-70"];
    s.bars = s.bars.map(b => ({...b, open:100, high:101, low:99, close:100}));
    const r = chronologicalSplit(s); expect(r.early.count).toBe(30); expect(r.recent.count).toBe(10);
    expect(r.early.summary).toMatchObject({simulatedCloses:0, winRate:null, averageNetPnl:null});
    expect(r.recent.summary).toMatchObject({simulatedCloses:0, winRate:null, averageNetPnl:null});
  });
  it("exports exact completed bars, both runs and boundaries without private plan details", () => {
    const s = makeSnapshot(81); s.plan.notes = "private note"; s.plan.checked = ["private checklist"];
    const before = JSON.stringify(s), split = chronologicalSplit(s), report = chronologicalSplitReport(s, split, context);
    const saved = JSON.parse(JSON.stringify(report));
    expect(saved).toMatchObject({format:"TradingNinjaPro.period-comparison.v1", engine:"TradingNinjaPro.backtest-engine.v1", boundary:60, context:{...context, mainEvaluationStartSignalIndex:60}});
    expect(saved.candles).toEqual(s.bars); expect(saved.earlier.trades).toEqual(split.early.trades); expect(saved.recent.trades).toEqual(split.recent.trades);
    expect(runBacktest(saved.candles.slice(0,saved.boundary), {...s.plan,...saved.plan}, saved.earlier.config)).toEqual(saved.earlier.trades);
    expect(runBacktest(saved.candles, {...s.plan,...saved.plan}, saved.recent.config)).toEqual(saved.recent.trades);
    expect(saved.earlier.summary).toEqual(summarizeBacktest(saved.earlier.trades)); expect(saved.recent.summary).toEqual(summarizeBacktest(saved.recent.trades));
    expect(JSON.stringify(saved)).not.toContain("private note"); expect(JSON.stringify(saved)).not.toContain("private checklist");
    expect(saved.plan).not.toHaveProperty("riskPercent"); expect(JSON.stringify(s)).toBe(before);
    report.candles[0]!.close = 123; report.earlier.trades[0]!.pnl = 123;
    expect(s.bars[0]!.close).not.toBe(123); expect(split.early.trades[0]!.pnl).not.toBe(123);
  });
  it("preserves canonical OHLCV including zero or missing volume while excluding provider extras", () => {
    const s = makeSnapshot();
    s.bars[0] = {...s.bars[0]!, volume:0, providerPrivate:"extra"} as typeof s.bars[number];
    const {volume: _volume, ...withoutVolume} = s.bars[1]!; void _volume; s.bars[1] = withoutVolume;
    const report = JSON.parse(JSON.stringify(chronologicalSplitReport(s, chronologicalSplit(s), context)));
    expect(report.candles[0].volume).toBe(0); expect(report.candles[0]).not.toHaveProperty("providerPrivate");
    expect(report.candles[1]).not.toHaveProperty("volume");
  });
  it("records actual split boundaries independently of the main evaluation window and no-trade results", () => {
    const s = makeSnapshot(40); s.config.startSignalIndex = 5; s.plan.conditions = ["rsi-above-70"];
    s.bars = s.bars.map(b => ({...b,open:100,high:101,low:99,close:100}));
    const r = chronologicalSplitReport(s, chronologicalSplit(s), context);
    expect(r.context.mainEvaluationStartSignalIndex).toBe(5); expect(r.boundary).toBe(30);
    expect(r.earlier.config.startSignalIndex).toBe(0); expect(r.recent.config.startSignalIndex).toBe(30);
    expect(r.earlier.trades).toEqual([]); expect(r.recent.summary.winRate).toBeNull();
  });
  it("clearly presents the two periods, limitations and demo dates", { timeout: 30_000 }, () => {
    render(<NinjaBacktestSplit snapshot={makeSnapshot()} context={context} />);
    const panel = screen.getByRole("region", {name:"Compare earlier and recent periods"});
    fireEvent.click(within(panel).getByRole("button", {name:"Compare periods"}));
    expect(within(panel).getByRole("region", {name:"Earlier period"})).toHaveTextContent("60 bars");
    expect(within(panel).getByRole("region", {name:"Recent period"})).toHaveTextContent("20 bars");
    expect(panel).toHaveTextContent("shifted demo dates"); expect(panel).toHaveTextContent("not automatically independent out-of-sample");
    expect(panel).toHaveTextContent("do not include these split results");
    expect(within(panel).getByRole("button", {name:"Download period comparison (JSON)"})).toBeInTheDocument();
    expect(within(panel).getAllByText(/fewer than 30 closes/)).toHaveLength(2); cleanup();
  });
  it("gives an actionable message for an insufficient sample", { timeout: 30_000 }, () => {
    render(<NinjaBacktestSplit snapshot={makeSnapshot(39)} context={context} />);
    fireEvent.click(screen.getByRole("button", {name:"Compare periods"}));
    expect(screen.getByRole("status")).toHaveTextContent("At least 40 completed bars"); cleanup();
  });
  it("does not refetch and clears the review when inputs change or another run starts", { timeout: 30_000 }, async () => {
    const s = makeSnapshot(), adapter = createDemoAdapter(); const fetch = vi.fn(async () => s.bars.map(c => ({...c, volume:c.volume ?? 0}))); adapter.marketData.getCandles = fetch;
    render(<NinjaBacktest plans={[s.plan]} adapter={adapter} demo />);
    fireEvent.change(screen.getByLabelText("Saved crypto plan"), {target:{value:s.plan.id}});
    fireEvent.click(screen.getByRole("button", {name:"Run backtest"}));
    fireEvent.click(await screen.findByRole("button", {name:"Compare periods"}));
    expect(fetch).toHaveBeenCalledTimes(1); expect(screen.getByRole("region", {name:"Recent period"})).toBeInTheDocument();
    const download = vi.spyOn(workspace, "downloadText").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", {name:"Download period comparison (JSON)"}));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledOnce();
    expect(JSON.parse(download.mock.calls[0]![1])).toMatchObject({format:"TradingNinjaPro.period-comparison.v1",boundary:60});
    download.mockRestore();
    fireEvent.change(screen.getByLabelText("Evaluation window"), {target:{value:"recent25"}});
    expect(screen.queryByRole("region", {name:"Recent period"})).toBeNull();
    fireEvent.click(screen.getByRole("button", {name:"Run backtest"}));
    expect(await screen.findByRole("button", {name:"Compare periods"})).toBeInTheDocument();
    expect(screen.queryByRole("region", {name:"Recent period"})).toBeNull(); cleanup();
  });
});
