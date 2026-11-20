/** Compact display, but never render a nonzero finite value as zero. */
export function snapshotNumber(value: number, digits: number, signed = false): string {
  if (value === 0) return (0).toFixed(digits);
  const fixed = value.toFixed(digits);
  const display = Number(fixed) === 0 ? value.toExponential(2) : fixed;
  return signed && value > 0 ? `+${display}` : display;
}
/** Prices use grouping when practical and scientific notation for tiny nonzero values. */
export function snapshotPrice(value: number): string {
  if (value !== 0 && Number(value.toFixed(5)) === 0) return value.toExponential(2);
  return value.toLocaleString(undefined, { maximumFractionDigits: 5 });
}
/** Shortest decimal representation that round-trips to the computed JS number. */
export function snapshotRaw(value: number | null): string {
  return value === null ? "Unavailable" : String(value);
}
