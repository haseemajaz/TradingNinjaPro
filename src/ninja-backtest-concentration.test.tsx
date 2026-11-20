import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { BacktestTrade } from "./ninja-backtest.ts";
import { backtestConcentration } from "./ninja-backtest-concentration.ts";
import { NinjaBacktestConcentration } from "./NinjaBacktestConcentration.tsx";
const trades = (values: number[]): BacktestTrade[] => values.map((pnl,i) => ({entryTime: i+1, exitTime:i+1, side:"long", entry:100, exit:100, quantity:1, fees:0, pnl, reason:"end", bothLevelsTouched:false, openBeyondStop:false}));
afterEach(cleanup);
describe("winning close concentration", () => {
  it("computes concentration and arithmetic removal on all unrounded outcomes", () => {
    const input = trades([10, -4, 5, 3, 2, 0]); const before = JSON.stringify(input);
    const result = backtestConcentration(input)!;
    expect(result).toMatchObject({ wins:4, largest:{pnl:10,closeNumber:1}, netWithoutLargest:6 });
    expect(result.topThreeShare).toBeCloseTo(18/20); expect(JSON.stringify(input)).toBe(before);
  });
  it("selects the first tied winner and retains other tied closes", () => {
    const r = backtestConcentration(trades([9, -20, 9, 2]))!;
    expect(r.largest).toEqual({pnl:9,closeNumber:1}); expect(r.netWithoutLargest).toBe(-9); expect(r.topThreeShare).toBe(1);
  });
  it("handles no winners, single wins, small values, and invalid outcomes without fabricated ratios", () => {
    expect(backtestConcentration([])).toEqual({wins:0,largest:null,topThreeShare:null,netWithoutLargest:null});
    expect(backtestConcentration(trades([-2,0]))!.largest).toBeNull();
    expect(backtestConcentration(trades([0.000001]))).toMatchObject({wins:1,topThreeShare:1,netWithoutLargest:0});
    expect(backtestConcentration(trades([NaN,1]))).toBeNull();
    expect(backtestConcentration(trades([Number.MAX_VALUE,Number.MAX_VALUE]))).toBeNull();
  });
  it("sums the remaining closes directly to avoid subtractive cancellation", () => {
    expect(backtestConcentration(trades([1e16, 1, 1]))!.netWithoutLargest).toBe(2);
  });
  it("preserves the sign of very small nonzero outcomes on screen", () => {
    render(<NinjaBacktestConcentration trades={trades([0.0000001, -0.0000002])} />);
    expect(screen.getByText("<0.000001 USDT gain")).toBeInTheDocument();
    expect(screen.getByText("<0.000001 USDT loss")).toBeInTheDocument();
  });
  it("renders methods and empty and error states", () => {
    const { rerender } = render(<NinjaBacktestConcentration trades={trades([10,-4,5,3,2,0])} />);
    const panel = screen.getByRole("region", {name:"How much depends on a few wins?"});
    expect(within(panel).getByText("90.0%")).toBeInTheDocument();
    expect(panel).toHaveTextContent("6.00 USDT"); expect(panel).toHaveTextContent("not rerun"); expect(panel).toHaveTextContent("excludes losses from the denominator");
    rerender(<NinjaBacktestConcentration trades={trades([-2,0])} />); expect(panel).toHaveTextContent("No winning closes");
    rerender(<NinjaBacktestConcentration trades={trades([NaN])} />); expect(panel).toHaveTextContent("unavailable");
  });
});
