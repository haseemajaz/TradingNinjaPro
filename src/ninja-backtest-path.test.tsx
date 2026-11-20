import { describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { BacktestTrade } from "./ninja-backtest.ts";
import { summarizeBacktest } from "./ninja-backtest.ts";
import { realisedClosePath, realisedDrawdownEpisode, realisedPathGeometry } from "./ninja-backtest-path.ts";
import { NinjaBacktestPath } from "./NinjaBacktestPath.tsx";
const trade = (pnl: number): BacktestTrade => ({ entryTime: 1, exitTime: 2, side: "long", entry: 100, exit: 100, quantity: 1, fees: 0, pnl, reason: "end", bothLevelsTouched: false, openBeyondStop: false });
const ts = (values: number[]) => values.map(trade);
describe("simulated realised close path", () => {
  it("starts at zero, uses net close order, counts a run below the peak, and resets on equal recovery", () => {
    const trades = ts([10, -4, 0, 4, -2, -1]);
    expect(realisedClosePath(trades)).toEqual({ points: [0, 10, 6, 6, 10, 8, 7], longestBelowPeakCloses: 2 });
    expect(summarizeBacktest(trades).maximumRealisedDrawdown).toBe(4);
  });
  it("counts initial and unfinished underwater runs, but not flat at the peak", () => {
    expect(realisedClosePath(ts([-2, 0, 1]))).toEqual({ points: [0, -2, -2, -1], longestBelowPeakCloses: 3 });
    expect(realisedClosePath(ts([0, 1, 0, 2])).longestBelowPeakCloses).toBe(0);
    expect(realisedClosePath([])).toEqual({ points: [0], longestBelowPeakCloses: 0 });
  });
  it("identifies the first deepest decline, the latest tied peak and first recovery", () => {
    expect(realisedDrawdownEpisode([0, 5, 5, 2, 1, 5, 4, 1, 5])).toEqual({ peakIndex: 2, troughIndex: 4, depth: 4, recoveryIndex: 5 });
    expect(realisedDrawdownEpisode([0, 10, 7, 12, 5, 4, 12, 13])).toEqual({ peakIndex: 3, troughIndex: 5, depth: 8, recoveryIndex: 6 });
    expect(realisedDrawdownEpisode([0, -2, -1])).toEqual({ peakIndex: 0, troughIndex: 1, depth: 2, recoveryIndex: null });
    expect(realisedDrawdownEpisode([0, 0, 1, 1])).toBeNull();
    expect(realisedDrawdownEpisode([0])).toBeNull();
    expect(realisedDrawdownEpisode([])).toBeNull();
  });
  it("matches the simulated realised drawdown metric across sequences", () => {
    for (const values of [[-1, -2, 5], [10, -2, 2, -4, 1], [0, 0], [1, -1, 1, -1]]) {
      const trades = ts(values);
      const episode = realisedDrawdownEpisode(realisedClosePath(trades).points);
      expect(episode?.depth ?? 0).toBe(summarizeBacktest(trades).maximumRealisedDrawdown);
    }
  });
  it("renders recovered, unrecovered and no-decline states", () => {
    const { rerender } = render(<NinjaBacktestPath trades={ts([5, -3, 3])} />);
    const panel = screen.getByLabelText("Largest realised drawdown");
    expect(panel).toHaveTextContent("3.00 USDT"); expect(panel).toHaveTextContent("Close 1"); expect(panel).toHaveTextContent("Close 2"); expect(panel).toHaveTextContent("Close 3");
    rerender(<NinjaBacktestPath trades={ts([-2, 1])} />); expect(panel).toHaveTextContent("Before first close"); expect(panel).toHaveTextContent("Not recovered");
    rerender(<NinjaBacktestPath trades={ts([0, 3])} />); expect(panel).toHaveTextContent("No decline below a prior peak"); cleanup();
  });
  it("generates finite steps and a zero baseline for mixed and flat paths", () => {
    const mixed = realisedPathGeometry([0, 10, -10]); expect(mixed).toMatchObject({ high: 10, low: -10, zeroY: 60 }); expect(mixed.path).toContain("H 500 V 8"); expect(mixed.path).toContain("H 1000 V 112");
    const flat = realisedPathGeometry([0, 0]); expect(flat).toMatchObject({ high: 0, low: 0, zeroY: 60 }); expect(flat.path).not.toMatch(/NaN|Infinity/);
  });
  it("offers a readable chart, close-indexed values and interpretation", () => {
    render(<NinjaBacktestPath trades={ts([10, -4, 4])} />);
    expect(screen.getByRole("img", { name: /starts at zero and ends at 10.00 USDT after 3 closes/ })).toBeInTheDocument();
    expect(screen.getByText("1 close")).toBeInTheDocument();
    expect(screen.getByText(/not account balance/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("View close-by-close cumulative values"));
    const rows = within(screen.getByRole("table")).getAllByRole("row"); expect(rows).toHaveLength(5); expect(rows[2]).toHaveTextContent("10.00 USDT"); expect(rows[3]).toHaveTextContent("6.00 USDT"); cleanup();
  });
  it("does not show a chart if there are no closes", () => { const { container } = render(<NinjaBacktestPath trades={[]} />); expect(container).toBeEmptyDOMElement(); cleanup(); });
});
