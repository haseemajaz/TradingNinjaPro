import { describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { BacktestTrade } from "./ninja-backtest.ts";
import { summariseBarSpans, tradeBarSpan } from "./ninja-backtest-span.ts";
import { NinjaBacktestLedger } from "./NinjaBacktestLedger.tsx";
const trade = (entryTime: number, exitTime: number): BacktestTrade => ({ entryTime, exitTime, side: "long", entry: 10, exit: 10, quantity: 1, fees: 0, pnl: 0, reason: "end", bothLevelsTouched: false, openBeyondStop: false });
describe("inclusive simulated bar spans", () => {
  it("counts entry and exit bars for all supported timeframes", () => {
    for (const [tf, seconds] of [["15m", 900], ["1h", 3600], ["4h", 14400], ["1d", 86400]] as const) {
      expect(tradeBarSpan(trade(100000, 100000), tf)).toBe(1);
      expect(tradeBarSpan(trade(100000, 100000 + 2 * seconds), tf)).toBe(3);
    }
  });
  it("uses the median, longest and same-bar count without changing trade order", () => {
    const input = [trade(10000, 20800), trade(20000, 20000), trade(30000, 33600), trade(40000, 40000)];
    expect(summariseBarSpans(input, "1h")).toEqual({ median: 1.5, longest: 4, sameBar: 2, total: 4 });
    expect(input[0]!.exitTime).toBe(20800);
    expect(summariseBarSpans(input.slice(0, 3), "1h")?.median).toBe(2);
    expect(summariseBarSpans([], "1h")).toBeNull();
  });
  it("fails closed for reversed, noninteger, nonfinite and mismatched bar times", () => {
    for (const t of [trade(10000, 9999), trade(10000, 10001), trade(0, 3600), trade(NaN, 3600), trade(10000, Infinity), trade(1.5, 3601.5)]) {
      expect(tradeBarSpan(t, "1h")).toBeNull();
      expect(summariseBarSpans([trade(10000,10000), t], "1h")).toBeNull();
    }
  });
  it("shows all-close summaries, row spans, filter independence and limitations", () => {
    const records = [{...trade(10000,10000), reason: "stop" as const}, {...trade(20000,23600), reason: "target" as const}];
    const { rerender } = render(<NinjaBacktestLedger trades={records} demo={true} timeframe="1h" />);
    const panel = screen.getByRole("region", { name: "Entry-to-exit bar span" });
    expect(panel).toHaveTextContent("1.5 bars"); expect(panel).toHaveTextContent("1 of 2");
    expect(panel).toHaveTextContent("not elapsed holding time");
    expect(within(screen.getByRole("table")).getAllByText(/^[12] bars?$/)).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Exit reason"), { target: { value: "stop" } });
    expect(panel).toHaveTextContent("1 of 2");
    rerender(<NinjaBacktestLedger trades={[trade(10000,10001)]} demo={false} timeframe="1h" />);
    expect(panel).toHaveTextContent("summary unavailable"); cleanup();
  });
});
