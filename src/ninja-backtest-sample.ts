import type { CandleData } from "./lib/indicators.ts";

/** Descriptive checks on the already validated, completed sample, not a data certification. */
export function inspectBacktestSample(bars: CandleData[]) {
  let missingVolume = 0, zeroVolume = 0, largeJumps = 0, unmeasurableJumps = 0, unmeasurableRanges = 0;
  let largestJump: { percent: number; time: number } | null = null;
  let largestRange: { percent: number; time: number } | null = null;
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i]!;
    if (bar.volume == null) missingVolume++;
    else if (bar.volume === 0) zeroVolume++;
    const range = (bar.high - bar.low) / bar.open * 100;
    if (!Number.isFinite(range)) unmeasurableRanges++;
    else if (!largestRange || range > largestRange.percent) largestRange = { percent: range, time: bar.time };
    if (i === 0) continue; // No previous close in the captured sample.
    const jump = (bar.open - bars[i - 1]!.close) / bars[i - 1]!.close * 100;
    if (!Number.isFinite(jump)) unmeasurableJumps++;
    else {
      if (Math.abs(jump) >= 1) largeJumps++;
      if (!largestJump || Math.abs(jump) > Math.abs(largestJump.percent)) largestJump = { percent: jump, time: bar.time };
    }
  }
  return { bars: bars.length, comparisons: Math.max(0, bars.length - 1), missingVolume, zeroVolume, largeJumps, unmeasurableJumps, unmeasurableRanges, largestJump, largestRange };
}
