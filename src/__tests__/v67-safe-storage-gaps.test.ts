import { afterEach, describe, expect, it, vi } from "vitest";
import { safeSession, safeStorage } from "@/lib/safe-storage";

/** v67 bundle B: cover the untested failure-mode guards in
 *  src/lib/safe-storage.ts — the session store, keys(),
 *  the "null" JSON fallback, and the store-unavailable paths. */

afterEach(() => {
  vi.restoreAllMocks();
  safeStorage.removeItem("oc_v67_a");
  safeStorage.removeItem("oc_v67_b");
  safeSession.removeItem("oc_v67_s");
});

describe("safe-storage gaps (v67)", () => {
  it("session store round-trips values", () => {
    expect(safeSession.setItem("oc_v67_s", "value")).toBe(true);
    expect(safeSession.getItem("oc_v67_s")).toBe("value");
    expect(safeSession.removeItem("oc_v67_s")).toBe(true);
    expect(safeSession.getItem("oc_v67_s")).toBeNull();
  });

  it("keys() lists stored keys", () => {
    safeStorage.setItem("oc_v67_a", "1");
    safeStorage.setItem("oc_v67_b", "2");
    const keys = safeStorage.keys();
    expect(keys).toContain("oc_v67_a");
    expect(keys).toContain("oc_v67_b");
  });

  it("getJSON falls back when the stored JSON is literally null", () => {
    safeStorage.setItem("oc_v67_a", "null");
    expect(safeStorage.getJSON("oc_v67_a", { ok: true })).toEqual({ ok: true });
  });

  it("setItem, removeItem and keys degrade when storage access is blocked", () => {
    // Access to the property itself throws when site data is blocked.
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("SecurityError");
    });
    expect(safeStorage.setItem("oc_v67_a", "x")).toBe(false);
    expect(safeStorage.removeItem("oc_v67_a")).toBe(false);
    expect(safeStorage.keys()).toEqual([]);
    expect(safeStorage.getItem("oc_v67_a")).toBeNull();
  });
});
