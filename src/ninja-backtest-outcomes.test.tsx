import { describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { BacktestTrade } from "./ninja-backtest.ts";
import { backtestOutcomes } from "./ninja-backtest-outcomes.ts";
import { NinjaBacktestOutcomes } from "./NinjaBacktestOutcomes.tsx";
const trade = (pnl: number): BacktestTrade => ({ entryTime: 1, exitTime: 2, side: "long", entry: 100, exit: 100, quantity: 1, fees: 0, pnl, reason: "end", bothLevelsTouched: false, openBeyondStop: false });
const trades = (values: number[]) => values.map(trade);
describe("simulated outcome distribution", () => {
  it("calculates odd and even medians and signed means without sorting the input", () => {
    const input = trades([5, -2, 0, 9, -6]);
    expect(backtestOutcomes(input)).toMatchObject({ median: 0, averageWin: 7, averageLoss: -4, wins: 2, losses: 2 });
    expect(input.map(t => t.pnl)).toEqual([5, -2, 0, 9, -6]);
    expect(backtestOutcomes(trades([9, -4, 3, 1])).median).toBe(2);
    expect(backtestOutcomes(trades([9])).median).toBe(9);
  });
  it("counts chronological streaks and treats flats as breaks", () => {
    expect(backtestOutcomes(trades([1, 2, 0, 4, -1, -2, -3, 0, -1]))).toMatchObject({ longestWinRun: 2, longestLossRun: 3 });
    expect(backtestOutcomes(trades([0, 0]))).toMatchObject({ median: 0, averageWin: null, averageLoss: null, longestWinRun: 0, longestLossRun: 0 });
    expect(backtestOutcomes([])).toMatchObject({ median: null, averageWin: null, averageLoss: null, longestWinRun: 0, longestLossRun: 0 });
    expect(backtestOutcomes(trades([0.000001, -0.000001]))).toMatchObject({ wins: 1, losses: 1 });
  });
  it("renders means, missing categories and explanatory limitations", () => {
    const { rerender } = render(<NinjaBacktestOutcomes trades={trades([3, -1, -2, 0])} />);
    const panel = screen.getByRole("region", { name: "Beyond the average" });
    expect(within(panel).getByText("-0.50 USDT")).toBeInTheDocument();
    expect(panel).toHaveTextContent("Mean of 2 closes below zero");
    expect(panel).toHaveTextContent("Longest losing streak2 closes");
    expect(panel).toHaveTextContent("not a prediction");
    rerender(<NinjaBacktestOutcomes trades={trades([0, 2])} />); expect(panel).toHaveTextContent("No losing closes");
    rerender(<NinjaBacktestOutcomes trades={trades([-2])} />); expect(panel).toHaveTextContent("No winning closes");
    rerender(<NinjaBacktestOutcomes trades={[]} />); expect(screen.queryByRole("region", { name: "Beyond the average" })).toBeNull(); cleanup();
  });
});
