import type { BacktestTrade } from "./ninja-backtest.ts";

/** Chronological cumulative net P&L after each simulated close, starting at zero.
 * Recovery is exact on unrounded numbers; a run still underwater at the end counts. */
export function realisedClosePath(trades: BacktestTrade[]) {
  const points = [0];
  let current = 0, peak = 0, run = 0, longestBelowPeakCloses = 0;
  for (const trade of trades) {
    current += trade.pnl; points.push(current);
    if (current >= peak) { peak = current; run = 0; }
    else { run++; longestBelowPeakCloses = Math.max(longestBelowPeakCloses, run); }
  }
  return { points, longestBelowPeakCloses };
}

/** A step plot on an ordinal close axis, never elapsed time or intratrade equity. */
export function realisedPathGeometry(points: number[]) {
  const high = Math.max(...points), low = Math.min(...points);
  const y = (value: number) => high === low ? 60 : 8 + (high - value) / (high - low) * 104;
  const step = points.length > 1 ? 1000 / (points.length - 1) : 0;
  let path = `M 0 ${y(points[0] ?? 0)}`;
  for (let i = 1; i < points.length; i++) path += ` H ${i * step} V ${y(points[i]!)}`;
  return { path, zeroY: y(0), high, low };
}

/** First deepest peak-to-trough decline in the close-indexed net P&L path.
 * Repeated peaks select the latest peak before the decline; tied depths keep the
 * first trough. Recovery is the first later close at or above that peak. */
export function realisedDrawdownEpisode(points: number[]) {
  let peak = points[0] ?? 0, peakIndex = 0;
  let episode: { peakIndex: number; troughIndex: number; depth: number; recoveryIndex: number | null } | null = null;
  for (let i = 1; i < points.length; i++) {
    const value = points[i]!;
    if (value >= peak) { peak = value; peakIndex = i; }
    else {
      const depth = peak - value;
      if (!episode || depth > episode.depth) episode = { peakIndex, troughIndex: i, depth, recoveryIndex: null };
    }
  }
  if (episode) {
    const threshold = points[episode.peakIndex]!;
    for (let i = episode.troughIndex + 1; i < points.length; i++) {
      if (points[i]! >= threshold) { episode.recoveryIndex = i; break; }
    }
  }
  return episode;
}
