import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { inspectBacktestSample } from "./ninja-backtest-sample.ts";
import { NinjaBacktestSample } from "./NinjaBacktestSample.tsx";
import { newPlan } from "./ninja-workspace.ts";
import type { CandleData } from "./lib/indicators.ts";

const bars: CandleData[] = [
  {time: 1700000000, open: 100, high: 102, low: 98, close: 100, volume: 1},
  {time: 1700003600, open: 101, high: 103, low: 100, close: 102, volume: 0},
  {time: 1700007200, open: 99, high: 102, low: 98, close: 100},
];
afterEach(cleanup);
describe("captured backtest sample", () => {
  it("computes signed jumps, range, and separate volume coverage without modifying bars", () => {
    const before = JSON.stringify(bars); const result = inspectBacktestSample(bars);
    expect(result).toMatchObject({ bars: 3, comparisons: 2, largeJumps: 2, missingVolume: 1, zeroVolume: 1, unmeasurableJumps: 0, unmeasurableRanges: 0 });
    expect(result.largestJump?.percent).toBeCloseTo(-3 / 102 * 100);
    expect(result.largestJump?.time).toBe(bars[2]!.time);
    expect(result.largestRange?.percent).toBeCloseTo(4 / 99 * 100);
    expect(JSON.stringify(bars)).toBe(before);
  });
  it("counts the inclusive threshold using unrounded values and keeps first ties", () => {
    const sample = [100,101,101].map((x,i) => ({time:i+1,open:x,high:x,low:100,close:100}));
    const r = inspectBacktestSample(sample);
    expect(r.largeJumps).toBe(2); expect(r.largestJump?.time).toBe(2);
    const under = [{time:1,open:100,high:100,low:100,close:100},{time:2,open:100.999,high:101,low:100,close:100.999}];
    expect(inspectBacktestSample(under).largeJumps).toBe(0);
  });
  it("handles empty, single, and unrepresentable percentages", () => {
    expect(inspectBacktestSample([])).toMatchObject({bars:0, comparisons:0, largestJump:null, largestRange:null});
    expect(inspectBacktestSample([bars[0]!]).largestJump).toBeNull();
    const extreme = [{time:1,open:1e-300,high:1e12,low:1e-300,close:1e-300},{time:2,open:1e12,high:1e12,low:1e12,close:1e12}];
    expect(inspectBacktestSample(extreme)).toMatchObject({unmeasurableJumps:1, unmeasurableRanges:1, largeJumps:0});
  });
  it("does not round a tiny nonzero jump to misleading negative zero", () => {
    const tiny = [{time:1,open:100,high:100,low:100,close:100},{time:2,open:99.9999,high:100,low:99.9999,close:100}];
    render(<NinjaBacktestSample snapshot={{id:2,bars:tiny,plan:newPlan(),config:{quantity:1,feePercent:0,slippagePercent:0}}} demo={false} />);
    expect(screen.getByText("<0.01% down")).toBeInTheDocument();
    expect(screen.queryByText("-0.00%")).toBeNull();
  });
  it("shows scoped interpretation and disclosure", () => {
    render(<NinjaBacktestSample snapshot={{id:1,bars,plan:newPlan(),config:{quantity:1,feePercent:0,slippagePercent:0,startSignalIndex:2}}} demo />);
    const panel = screen.getByRole("region", {name:"Inspect the captured sample"});
    expect(panel).toHaveTextContent("3 bars · shifted demo dates");
    expect(panel).toHaveTextContent("2 / 2"); expect(panel).toHaveTextContent("1 missing · 1 zero");
    fireEvent.click(within(panel).getByText("How to interpret these checks"));
    expect(panel).toHaveTextContent("including indicator warm-up bars");
    expect(panel).toHaveTextContent("not a quality verdict"); expect(panel).toHaveTextContent("not included in the existing downloads");
  });
});
