import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NinjaJournalReview } from "../NinjaJournalReview.tsx";
import { filterJournal, journalExportText } from "../lib/journal-review.ts";
import type { JournalEntry } from "../ninja-workspace.ts";

/**
 * v49 bundle 2: the dashboard journal review — read-only, searchable,
 * filterable, and its export contains exactly the filtered view.
 */

const entry = (patch: Partial<JournalEntry>): JournalEntry => ({
  id: Math.random().toString(36).slice(2), accountId: "a1", tags: [], notes: "", createdAt: "2026-11-20T10:00:00.000Z", ...patch,
});

const entries: JournalEntry[] = [
  entry({ id: "e1", symbolName: "BTCUSD", side: "long", setupType: "EMA cross", emotion: "calm", rating: 4, pnl: 120, tags: ["trend"], notes: "Waited for the retest and it paid.", createdAt: "2026-11-20T10:00:00.000Z" }),
  entry({ id: "e2", symbolName: "ETHUSD", side: "short", setupType: "Range fade", emotion: "rushed", rating: 2, pnl: -45, tags: ["mistake"], notes: "Chased the breakout, no confirmation.", createdAt: "2026-11-21T09:00:00.000Z" }),
  entry({ id: "e3", symbolName: "BTCUSD", notes: "Watching the weekly level.", createdAt: "2026-11-22T08:00:00.000Z" }),
];

describe("filterJournal", () => {
  it("matches text across notes, setup, emotion and tags, case-insensitively", () => {
    expect(filterJournal(entries, "RETEST", "").map((e) => e.id)).toEqual(["e1"]);
    expect(filterJournal(entries, "range fade", "").map((e) => e.id)).toEqual(["e2"]);
    expect(filterJournal(entries, "mistake", "").map((e) => e.id)).toEqual(["e2"]);
    expect(filterJournal(entries, "weekly", "").map((e) => e.id)).toEqual(["e3"]);
  });
  it("combines the symbol filter with the query", () => {
    expect(filterJournal(entries, "", "BTCUSD").map((e) => e.id)).toEqual(["e1", "e3"]);
    expect(filterJournal(entries, "retest", "ETHUSD")).toEqual([]);
  });
});

describe("journalExportText", () => {
  it("contains exactly the given entries with their facts", () => {
    const text = journalExportText([entries[0]!]);
    expect(text).toContain("1 entry");
    expect(text).toContain("Waited for the retest");
    expect(text).toContain("P&L 120");
    expect(text).not.toContain("Chased the breakout");
  });
});

describe("NinjaJournalReview", () => {
  it("renders newest first and narrows by search", () => {
    render(<NinjaJournalReview entries={entries} />);
    const articles = document.querySelectorAll("article");
    expect(articles[0]?.textContent).toContain("Watching the weekly level");
    expect(screen.getByText("Showing 3 of 3 entries.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Search/), { target: { value: "chased" } });
    expect(screen.getByText("Showing 1 of 3 entries.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export text" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeTruthy();
  });
  it("shows the empty state when there are no entries at all", () => {
    render(<NinjaJournalReview entries={[]} />);
    expect(screen.getByText(/No journal entries yet/)).toBeTruthy();
  });
});
