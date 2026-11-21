import type { Candle } from "../schemas.ts";

/**
 * Columnar form of a bundled candle series (v40): each field stored once as
 * a parallel array instead of an array of objects repeating the keys per
 * candle. Produced by scripts/fetch-demo-data.mjs (via
 * scripts/lib-columnar.mjs); decoded here, once, at load time.
 */
export interface ColumnarCandles {
  t: number[];
  o: number[];
  h: number[];
  l: number[];
  c: number[];
  v: number[];
}

function isNumberArray(x: unknown): x is number[] {
  return Array.isArray(x) && x.every((n) => typeof n === "number");
}

/**
 * Decode a columnar bundle back to candle objects. Returns null when the
 * shape is wrong (missing/misaligned/non-numeric arrays) — the caller treats
 * that as a corrupt bundle and rejects the whole series, exactly as it did
 * for malformed object arrays.
 */
export function decodeColumnar(input: unknown): Candle[] | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const col = input as Partial<ColumnarCandles>;
  if (![col.t, col.o, col.h, col.l, col.c, col.v].every(isNumberArray)) return null;
  const n = col.t!.length;
  if ([col.o, col.h, col.l, col.c, col.v].some((a) => a!.length !== n)) return null;
  const out: Candle[] = new Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = { time: col.t![i]!, open: col.o![i]!, high: col.h![i]!, low: col.l![i]!, close: col.c![i]!, volume: col.v![i]! };
  }
  return out;
}

/** Encode candles to the columnar shape (used by tests to pin the format). */
export function encodeColumnar(candles: readonly Candle[]): ColumnarCandles {
  const t: number[] = [], o: number[] = [], h: number[] = [], l: number[] = [], c: number[] = [], v: number[] = [];
  for (const bar of candles) {
    t.push(bar.time); o.push(bar.open); h.push(bar.high);
    l.push(bar.low); c.push(bar.close); v.push(bar.volume);
  }
  return { t, o, h, l, c, v };
}
