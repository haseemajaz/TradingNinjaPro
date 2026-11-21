/**
 * Columnar encoding for the bundled demo candle series (v40).
 *
 * The series used to ship as an array of objects with the keys repeated per
 * candle ({"time":…,"open":…} × thousands) — 4.2 MB of JSON across 49 files.
 * The columnar shape stores each field once as a parallel array, which cuts
 * the raw size by ~half and gzips better. The runtime decoder is
 * src/services/demo/data-codec.ts; the round-trip test there pins the two
 * implementations to identical behaviour.
 */
export function encodeColumnar(candles) {
  const t = [], o = [], h = [], l = [], c = [], v = [];
  for (const bar of candles) {
    t.push(bar.time); o.push(bar.open); h.push(bar.high);
    l.push(bar.low); c.push(bar.close); v.push(bar.volume);
  }
  return { t, o, h, l, c, v };
}
