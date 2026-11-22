import { describe, expect, it } from "vitest";
import { isValidBundledSeries, loadSeries } from "./candles.ts";
import { decodeColumnar, encodeColumnar } from "./data-codec.ts";
const bars = () => Array.from({ length: 3 }, (_, i) => ({ time: 1700000000 + i * 3600, open: 10, high: 12, low: 9, close: 11, volume: 5 }));
describe("bundled candle validation", () => {
  it("accepts a complete valid sequence and loads real bundled data", async () => {
    expect(isValidBundledSeries(bars(), "1h")).toBe(true);
    expect((await loadSeries("BTCUSD", "1h")).length).toBeGreaterThan(30);
  });
  it("validates every shipped instrument/timeframe bundle", { timeout: 30_000 }, async () => {
    const bundles = import.meta.glob<{ default: unknown }>("./data/*.json");
    const files = Object.keys(bundles).filter((name) => /_(1m|5m|15m|30m|1h|4h|1d|1w)\.json$/.test(name));
    expect(files).toHaveLength(48);
    for (const name of files) {
      const timeframe = name.match(/_(1m|5m|15m|30m|1h|4h|1d|1w)\.json$/)![1]!;
      const raw = (await bundles[name]!()).default;
      const data = decodeColumnar(raw);
      expect(data, name).not.toBeNull();
      expect(isValidBundledSeries(data, timeframe), name).toBe(true);
      // The shipped payload is exactly the columnar encoding of the decoded
      // series — this pins the fetch script's encoder to the runtime format.
      expect(encodeColumnar(data!), name).toEqual(raw);
    }
  });
  it("rejects malformed first and last bars instead of silently dropping them", () => {
    const first = bars(); first[0]!.open = NaN;
    const last = bars(); last[2]!.high = 1;
    expect(isValidBundledSeries(first, "1h")).toBe(false);
    expect(isValidBundledSeries(last, "1h")).toBe(false);
  });
  it("rejects gaps, duplicates, invalid volume and unknown timeframes", () => {
    const gap = bars(); gap.splice(1, 1);
    const duplicate = bars(); duplicate[2]!.time = duplicate[1]!.time;
    const volume = bars(); volume[1]!.volume = -1;
    for (const input of [gap, duplicate, volume, [null], {}]) expect(isValidBundledSeries(input, "1h")).toBe(false);
    expect(isValidBundledSeries(bars(), "unknown")).toBe(false);
  });
});
