import { describe, expect, it } from "vitest";
import { journalExportCsv } from "../lib/journal-review.ts";
import type { JournalEntry } from "../ninja-workspace.ts";

/** v63 bundle B: pin the CSV quoter's untested branches (RFC 4180). */

const entry = (over: Partial<JournalEntry>): JournalEntry => ({
  id: "e1", accountId: "a1", tags: [], notes: "plain",
  symbolName: "BTCUSD", side: "long", entryPrice: 100, exitPrice: 110,
  pnl: 10, setupType: "breakout", emotion: "calm", rating: 4,
  createdAt: "2026-12-14T00:00:00.000Z", ...over,
});

describe("journalExportCsv edge branches (v63)", () => {
  it("quotes notes containing a comma, a quote and a newline", () => {
    const csv = journalExportCsv([entry({ notes: 'held, then "sold"\nnext day' })]);
    expect(csv).toContain('"held, then ""sold""\nnext day"');
  });
  it("leaves plain fields unquoted and empties absent ones", () => {
    const csv = journalExportCsv([entry({
      side: undefined, entryPrice: undefined, exitPrice: undefined,
      pnl: undefined, setupType: undefined, emotion: undefined,
      rating: undefined, symbolName: undefined,
    })]);
    const row = csv.trim().split("\n")[1] ?? "";
    expect(row).toContain("2026-12-14T00:00:00.000Z");
    expect(row.split(",").length).toBe(11);
  });
  it("returns the header alone for an empty list", () => {
    expect(journalExportCsv([])).toBe(
      "createdAt,symbolName,side,entryPrice,exitPrice,pnl,setupType,emotion,rating,tags,notes\n",
    );
  });
  it("joins multiple tags with a semicolon and space", () => {
    const csv = journalExportCsv([entry({ tags: ["a", "b"] })]);
    expect(csv).toContain("a; b");
  });
});

describe("filterJournal undefined symbol (v64)", () => {
  it("searches an entry whose symbol name is undefined", async () => {
    const { filterJournal } = await import("../lib/journal-review.ts");
    const found = filterJournal(
      [{ id: "e1", accountId: "a1", tags: [], notes: "breakout note", symbolName: undefined, createdAt: "2026-12-14T00:00:00.000Z" }],
      "breakout", "",
    );
    expect(found).toHaveLength(1);
  });
});
