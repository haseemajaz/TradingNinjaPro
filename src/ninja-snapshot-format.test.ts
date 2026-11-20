import { describe, expect, it } from "vitest";
import { snapshotNumber, snapshotPrice, snapshotRaw } from "./ninja-snapshot-format.ts";
describe("snapshot display precision", () => {
  it("does not display nonzero small values as zero, and keeps their sign", () => {
    expect(snapshotNumber(0.000001, 2, true)).toBe("+1.00e-6");
    expect(snapshotNumber(-0.000001, 2, true)).toBe("-1.00e-6");
    expect(snapshotPrice(1e-10)).toBe("1.00e-10");
    expect(snapshotPrice(-1e-10)).toBe("-1.00e-10");
    expect(snapshotNumber(Number.MIN_VALUE, 2)).not.toBe("0.00");
  });
  it("keeps ordinary rounding and represents true zero without negative zero", () => {
    expect(snapshotNumber(1.234, 2, true)).toBe("+1.23");
    expect(snapshotNumber(-1.234, 2, true)).toBe("-1.23");
    expect(snapshotNumber(-0, 2, true)).toBe("0.00");
    expect(snapshotRaw(null)).toBe("Unavailable");
    const values = [29.9999999, 30.0000001, Number.MIN_VALUE, -1e-12];
    for (const value of values) expect(Number(snapshotRaw(value))).toBe(value);
  });
});
