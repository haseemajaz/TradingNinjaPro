import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NinjaJournalReview } from "../NinjaJournalReview.tsx";
import { journalExportText, journalStreaks } from "../lib/journal-review.ts";
import type { JournalEntry } from "../ninja-workspace.ts";

/** v59 bundle A: journal win/loss streaks. */

const entry = (id: string, day: number, pnl?: number): JournalEntry => ({
  id, accountId: "a1", tags: [], notes: "", pnl,
  createdAt: `2026-12-${String(day).padStart(2, "0")}T10:00:00.000Z`,
});

// Deliberately unordered input; chronological: W W L W(be) W W W, plus a P&L-less entry.
const entries = [
  entry("e5", 5, 0), entry("e1", 1, 10), entry("e7", 7, 30), entry("e3", 3, -5),
  entry("e2", 2, 20), entry("e8", 8), entry("e4", 4, 15), entry("e6", 6, 25),
];

describe("journalStreaks (v59)", () => {
  it("counts current/longest over P&L entries oldest-first; breakeven breaks", () => {
    expect(journalStreaks(entries)).toEqual({ current: 2, longestWin: 2, longestLoss: 1, counted: 7 });
    expect(journalStreaks([entry("a", 1, -1), entry("b", 2, -2), entry("c", 3, -3)]))
      .toEqual({ current: -3, longestWin: 0, longestLoss: 3, counted: 3 });
    expect(journalStreaks([])).toEqual({ current: 0, longestWin: 0, longestLoss: 0, counted: 0 });
  });

  it("export and panel state the streaks with the counting rule", () => {
    expect(journalExportText(entries)).toContain("Streaks (P&L entries only");
    render(<NinjaJournalReview entries={entries} />);
    expect(screen.getByText(/longest winning 2 · longest losing 1/)).toBeTruthy();
  });
});
