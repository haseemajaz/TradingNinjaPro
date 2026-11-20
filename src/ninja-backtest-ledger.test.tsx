import { describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { BacktestTrade } from "./ninja-backtest.ts";
import { backtestTradesCsv, breakdownByExit, executionDiagnostics } from "./ninja-backtest-ledger.ts";
import { NinjaBacktestLedger } from "./NinjaBacktestLedger.tsx";
const trade = (reason: BacktestTrade["reason"], pnl: number, index: number): BacktestTrade => ({ entryTime: 1700000000 + index * 3600, exitTime: 1700003600 + index * 3600, side: "long", entry: 101.123456789, exit: 102, quantity: 0.01, fees: 0.2, pnl, reason, bothLevelsTouched: false, openBeyondStop: false });
const trades = [trade("stop", -2, 0), trade("stop", -3, 2), trade("target", 0.1, 4)];
describe("backtest trade breakdown and CSV", () => {
  it("aggregates net results independently of the on-screen filter", () => {
    expect(breakdownByExit(trades)).toEqual([{ reason: "stop", count: 2, netPnl: -5 }, { reason: "target", count: 1, netPnl: 0.1 }, { reason: "end", count: 0, netPnl: 0 }]);
    expect(breakdownByExit([]).every((group) => group.count === 0 && group.netPnl === 0)).toBe(true);
  });
  it("exports unrounded numeric values and UTC bar-open times, including an empty file header", () => {
    const csv = backtestTradesCsv(trades); const lines = csv.trimEnd().split("\r\n");
    expect(lines).toHaveLength(4); expect(lines[0]).toContain("entry_bar_open_utc");
    expect(lines[1]).toBe("2023-11-14T22:13:20.000Z,2023-11-14T23:13:20.000Z,long,101.123456789,102,0.01,0.2,-2,stop,false,false");
    expect(backtestTradesCsv([]).trimEnd().split("\r\n")).toHaveLength(1);
  });
  it("counts overlapping assumptions and preserves boolean flags in CSV", () => {
    const flags = [{ ...trades[0]!, bothLevelsTouched: true, openBeyondStop: true }, trades[1]!];
    expect(executionDiagnostics(flags)).toEqual({ bothLevelsTouched: 1, openBeyondStop: 1 });
    expect(executionDiagnostics([])).toEqual({ bothLevelsTouched: 0, openBeyondStop: 0 });
    expect(backtestTradesCsv(flags)).toContain(",stop,true,true");
    render(<NinjaBacktestLedger trades={flags} demo={false} timeframe="1h" />);
    const panel = screen.getByRole("region", { name: "Execution assumptions to review" });
    expect(within(panel).getByText("Both stop and target touched")).toBeInTheDocument();
    expect(within(panel).getByText(/counts can overlap/)).toBeInTheDocument();
    expect(screen.getByText("Both levels touched")).toBeInTheDocument();
    expect(screen.getByText("Open beyond stop", { selector: "small" })).toBeInTheDocument();
    cleanup();
  });
  it("filters visible rows, keeps breakdown unchanged, and offers an empty state", () => {
    render(<NinjaBacktestLedger trades={trades} demo={true} timeframe="1h" />);
    expect(screen.getByText(/Showing 3 of 3/)).toBeInTheDocument();
    expect(screen.getByText(/demo dates are shifted/)).toBeInTheDocument();
    expect(screen.getByText("2 closes")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Exit reason"), { target: { value: "target" } });
    expect(screen.getByText(/Showing 1 of 3/)).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText("2 closes")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Exit reason"), { target: { value: "end" } });
    expect(screen.getByText(/No simulated closes match/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download all trades (CSV)" })).toBeEnabled();
    cleanup();
  });
});
