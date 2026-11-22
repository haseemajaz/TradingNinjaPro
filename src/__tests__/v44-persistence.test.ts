import { describe, expect, it } from "vitest";
import { chooseStoredRecord } from "../ninja-session.ts";
import { idbStorage } from "../lib/idb-storage.ts";

/**
 * v44 bundle C (audit F4 / Bundle D): the account's boot choice between
 * its two stores, and the IndexedDB wrapper's cannot-crash contract.
 * The real IDB round-trip is covered by e2e (jsdom has no IndexedDB —
 * which is itself the fallback case exercised here).
 */

const at = (savedAt: string) => JSON.stringify({ savedAt, account: {} });
const savedAtOf = (text: string): string | null => {
  try {
    const parsed = JSON.parse(text) as { savedAt?: unknown };
    return typeof parsed.savedAt === "string" ? parsed.savedAt : null;
  } catch {
    return null;
  }
};

describe("chooseStoredRecord", () => {
  it("reports none when neither store holds a record", () => {
    expect(chooseStoredRecord(null, null, savedAtOf)).toEqual({ kind: "none" });
  });

  it("uses the only record present, from either store", () => {
    expect(chooseStoredRecord(at("2026-11-22T10:00:00.000Z"), null, savedAtOf))
      .toEqual({ kind: "record", source: "indexeddb", text: at("2026-11-22T10:00:00.000Z") });
    expect(chooseStoredRecord(null, at("2026-11-22T10:00:00.000Z"), savedAtOf))
      .toEqual({ kind: "record", source: "local", text: at("2026-11-22T10:00:00.000Z") });
  });

  it("prefers the newer record when the copies disagree", () => {
    const older = at("2026-11-22T09:00:00.000Z");
    const newer = at("2026-11-22T10:00:00.000Z");
    expect(chooseStoredRecord(newer, older, savedAtOf)).toMatchObject({ kind: "record", source: "indexeddb" });
    expect(chooseStoredRecord(older, newer, savedAtOf)).toMatchObject({ kind: "record", source: "local" });
  });

  it("falls back to the readable copy when the other is unreadable", () => {
    const good = at("2026-11-22T09:00:00.000Z");
    expect(chooseStoredRecord("{corrupt", good, savedAtOf)).toMatchObject({ kind: "record", source: "local" });
    expect(chooseStoredRecord(good, "{corrupt", savedAtOf)).toMatchObject({ kind: "record", source: "indexeddb" });
  });

  it("blocks when records exist but none is readable", () => {
    expect(chooseStoredRecord("{corrupt", null, savedAtOf)).toEqual({ kind: "blocked" });
    expect(chooseStoredRecord("{corrupt", "also corrupt", savedAtOf)).toEqual({ kind: "blocked" });
  });
});

describe("idbStorage without IndexedDB (jsdom)", () => {
  it("resolves null / false instead of throwing", async () => {
    expect(await idbStorage.get("tnp-v2-account:demo")).toBeNull();
    expect(await idbStorage.set("k", "v")).toBe(false);
    expect(await idbStorage.remove("k")).toBe(false);
  });
});
