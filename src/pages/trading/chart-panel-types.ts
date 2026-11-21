
// Shared types for the ChartPanel module family (v38 decomposition).
// Extracted verbatim from ChartPanel.tsx — no behavioural change.
import type { CHART_COLORS } from "./constants.ts";

export interface OhlcvLegend {
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  change: number;
}

export type ChartColors = (typeof CHART_COLORS)["dark"];

export type Ref<T> = { current: T };

export type LiveCandleData = {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  timestamp: number;
};
