import { atr, bollingerBands, ema, macd, rsi, sma, type CandleData } from "./lib/indicators.ts";
import type { ScannerSettings } from "./ninja-workspace.ts";

export const SNAPSHOT_SECONDS: Record<ScannerSettings["timeframe"], number> = { "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400 };
export type HistorySensitivity = { shortBars: number; emaDifferencePercent: number | null; rsiDifferencePoints: number | null };
export type TechnicalSnapshot = { historySensitivity: HistorySensitivity | null; close: number; rsi: number; sma20: number; ema50: number; atr14: number; atrPercent: number; macdHistogram: number; high20: number; low20: number; changePercent: number; bollingerUpper: number; bollingerLower: number; bollingerPercentB: number | null; relativeVolume: number | null; priceVsSma20Percent: number | null; rangePositionPercent: number | null; return20Percent: number | null; logReturnVolatility20Percent: number | null; barTime: number; stale: boolean; bars: number };
/** The current bar is stale once the next expected completed bar is missing. */
export function snapshotIsStale(barTime: number, timeframe: ScannerSettings["timeframe"], now: number): boolean {
  return now - (barTime + SNAPSHOT_SECONDS[timeframe]) * 1000 >= SNAPSHOT_SECONDS[timeframe] * 1000;
}
/** Strictly validate candles before calculating. A forming candle is never included. */
export function technicalSnapshot(data: CandleData[], timeframe: ScannerSettings["timeframe"], now: number): TechnicalSnapshot {
  const interval = SNAPSHOT_SECONDS[timeframe];
  if (!Array.isArray(data) || data.length > 1000 || !Number.isFinite(now)) throw new Error("Invalid candle history.");
  for (let i = 0; i < data.length; i++) {
    const c = data[i]!;
    if (!c || !Number.isInteger(c.time) || c.time <= 0 || c.time * 1000 > now || ![c.open, c.high, c.low, c.close].every(Number.isFinite) || c.open <= 0 || c.low <= 0 || c.close <= 0 || c.high > 1e12 || c.high < Math.max(c.open, c.close) || c.low > Math.min(c.open, c.close) || (c.volume != null && (!Number.isFinite(c.volume) || c.volume < 0)) || (i > 0 && c.time - data[i - 1]!.time !== interval)) throw new Error("Invalid, gapped or unordered candle history.");
  }
  const bars = data.filter((c) => (c.time + interval) * 1000 <= now).slice(-100);
  if (bars.length < 50) throw new Error("At least 50 completed candles are required.");
  const last = bars.at(-1)!; const previous = bars.at(-2)!;
  const sma20 = sma(bars, 20).at(-1)?.value, ema50 = ema(bars, 50).at(-1)?.value, strength = rsi(bars, 14).at(-1)?.value, volatility = atr(bars, 14).at(-1)?.value, histogram = macd(bars).histogram.at(-1)?.value;
  if ([sma20, ema50, strength, volatility, histogram].some((v) => v == null || !Number.isFinite(v))) throw new Error("Indicator calculation unavailable.");
  const recent = bars.slice(-20);
  const high20 = Math.max(...recent.map((c) => c.high)), low20 = Math.min(...recent.map((c) => c.low));
  const rawDistance = (last.close - sma20!) / sma20! * 100;
  const priceVsSma20Percent = Number.isFinite(rawDistance) ? rawDistance : null;
  const rawRangePosition = high20 > low20 ? (last.close - low20) / (high20 - low20) * 100 : null;
  const rangePositionPercent = rawRangePosition != null && Number.isFinite(rawRangePosition) ? rawRangePosition : null;
  // Twenty consecutive close-to-close log returns from 21 completed closes.
  // Population dispersion per bar; do not annualize or imply a forecast.
  const closes21 = bars.slice(-21).map((bar) => bar.close);
  const logReturns = closes21.slice(1).map((value, i) => Math.log(value) - Math.log(closes21[i]!));
  const meanReturn = logReturns.reduce((sum, value) => sum + value, 0) / logReturns.length;
  const volatility20 = Math.sqrt(logReturns.reduce((sum, value) => sum + (value - meanReturn) ** 2, 0) / logReturns.length) * 100;
  const rawReturn20 = (last.close / closes21[0]! - 1) * 100;
  const return20Percent = Number.isFinite(rawReturn20) ? rawReturn20 : null;
  const logReturnVolatility20Percent = Number.isFinite(volatility20) ? volatility20 : null;
  const bands = bollingerBands(bars, 20, 2), upper = bands.upper.at(-1)?.value, lower = bands.lower.at(-1)?.value;
  const atrPercent = volatility! / last.close * 100, changePercent = (last.close / previous.close - 1) * 100;
  if (![atrPercent, changePercent, upper, lower].every((v) => v != null && Number.isFinite(v)) || strength! < 0 || strength! > 100 || volatility! < 0) throw new Error("Indicator calculation unavailable.");
  const rawPercentB = upper! > lower! ? (last.close - lower!) / (upper! - lower!) : null;
  const bollingerPercentB = rawPercentB != null && Number.isFinite(rawPercentB) ? rawPercentB : null;
  const prior = bars.slice(-21, -1);
  const validVolume = last.volume != null && prior.length === 20 && prior.every((bar) => bar.volume != null);
  const avgVolume = validVolume ? prior.reduce((sum, bar) => sum + bar.volume!, 0) / 20 : 0;
  const rawRelativeVolume = validVolume && Number.isFinite(avgVolume) && avgVolume > 0 ? last.volume! / avgVolume : null;
  const relativeVolume = rawRelativeVolume != null && Number.isFinite(rawRelativeVolume) ? rawRelativeVolume : null;
  // A second, intentionally shorter initialization on the same ending bars.
  // Differences reflect this particular 50-bar comparison, not accuracy.
  let historySensitivity: HistorySensitivity | null = null;
  if (bars.length > 50) {
    const short = bars.slice(-50);
    const shortEma = ema(short, 50).at(-1)?.value;
    const shortRsi = rsi(short, 14).at(-1)?.value;
    const emaDelta = shortEma == null ? NaN : (shortEma - ema50!) / ema50! * 100;
    const rsiDelta = shortRsi == null ? NaN : shortRsi - strength!;
    historySensitivity = { shortBars: 50, emaDifferencePercent: Number.isFinite(emaDelta) ? emaDelta : null, rsiDifferencePoints: Number.isFinite(rsiDelta) ? rsiDelta : null };
  }
  return { historySensitivity, close: last.close, sma20: sma20!, ema50: ema50!, rsi: strength!, atr14: volatility!, atrPercent, macdHistogram: histogram!, high20, low20, changePercent, priceVsSma20Percent, rangePositionPercent, return20Percent, logReturnVolatility20Percent, bollingerUpper: upper!, bollingerLower: lower!, bollingerPercentB, relativeVolume, barTime: last.time, stale: snapshotIsStale(last.time, timeframe, now), bars: bars.length };
}
