import { describe, expect, it } from "vitest";
import { formatDate } from "../lib/utils.ts";
import {
  ensureDefined,
  ensureNotNull,
} from "../lib/chart-plugins/helpers/assertions.ts";

/** v71 bundle B: the two untested pure assertion guards (used by
 *  plugin-base's chart()/series() getters) and formatDate, the
 *  utils sibling that survived while formatDateFull was removed
 *  as provably dead. */

describe("ensureDefined (v71)", () => {
  it("returns the value when defined", () => {
    expect(ensureDefined(42)).toBe(42);
    expect(ensureDefined("x")).toBe("x");
  });

  it("throws on undefined", () => {
    expect(() => ensureDefined(undefined)).toThrow("Value is undefined");
  });
});

describe("ensureNotNull (v71)", () => {
  it("returns the value when not null", () => {
    expect(ensureNotNull(42)).toBe(42);
    expect(ensureNotNull(undefined)).toBeUndefined();
  });

  it("throws on null", () => {
    expect(() => ensureNotNull(null)).toThrow("Value is null");
  });
});

describe("formatDate (v71)", () => {
  it("formats a Date input", () => {
    // Local components, so the pinned en-US output does not depend
    // on the runner's timezone.
    expect(formatDate(new Date(2026, 11, 16, 14, 30))).toBe(
      "Dec 16, 02:30 PM",
    );
  });

  it("formats a string input", () => {
    expect(formatDate("2026-12-16T09:05:00")).toBe("Dec 16, 09:05 AM");
  });
});
