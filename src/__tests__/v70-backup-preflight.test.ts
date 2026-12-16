import { describe, expect, it } from "vitest";
import { preflightBackup } from "../ninja-session.ts";

/** v70 bundle B: the three remaining branches of preflightBackup —
 *  the guard that bounds untrusted backup trees before Zod traverses
 *  them. The oversized-collection and excessive-nesting throws are
 *  already covered in src/ninja-v02.test.ts. */

describe("preflightBackup remaining guards (v70)", () => {
  it("rejects text over 20,000 chars", () => {
    expect(() => preflightBackup({ note: "x".repeat(20_001) })).toThrow(
      /Backup text is too large/,
    );
  });

  it("rejects the same object referenced twice", () => {
    const shared = { a: 1 };
    expect(() => preflightBackup({ x: shared, y: shared })).toThrow(
      /repeated or cyclic/,
    );
  });

  it("rejects a self-referential cycle", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(() => preflightBackup(cyclic)).toThrow(/repeated or cyclic/);
  });

  it("rejects a tree over 500,000 nodes without tripping other guards", () => {
    // 50 objects x 100 keys x a 100-item array: ~505,000 nodes,
    // depth 3, arrays of 100, objects of 100 keys, short strings.
    const wide: Record<string, unknown> = {};
    for (let i = 0; i < 50; i++) {
      const obj: Record<string, unknown> = {};
      for (let j = 0; j < 100; j++) obj[`k${j}`] = Array.from({ length: 100 }, () => null);
      wide[`o${i}`] = obj;
    }
    expect(() => preflightBackup(wide)).toThrow(/too large or deeply nested/);
  });

  it("passes a small plain object through", () => {
    expect(() => preflightBackup({ a: 1, b: ["x"], c: { d: true } })).not.toThrow();
  });
});
