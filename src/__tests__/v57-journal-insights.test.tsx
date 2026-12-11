import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NinjaJournalReview } from "../NinjaJournalReview.tsx";
import { journalExportText, journalInsights } from "../lib/journal-review.ts";
import type { JournalEntry } from "../ninja-workspace.ts";

/** v57 bundle B: journal insights by side (long vs short). */

const entry = (patch: Partial<JournalEntry>): JournalEntry => ({
  id: Math.random().toString(36).slice(2), accountId: "a1", tags: [], notes: "", createdAt: "2026-12-01T10:00:00.000Z", ...patch,
});

const entries: JournalEntry[] = [
  entry({ id: "e1", side: "long", pnl: 80 }),
  entry({ id: "e2", side: "long", pnl: -20 }),
  entry({ id: "e3", side: "short", pnl: 45 }),
  entry({ id: "e4", side: "short" }),
  entry({ id: "e5", pnl: 10 }),
];

describe("journalInsights by side (v57)", () => {
  it("groups long/short with Unspecified, honest denominators", () => {
    const { bySide } = journalInsights(entries);
    expect(bySide.map((g) => [g.label, g.entries])).toEqual([["long", 2], ["short", 2], ["Unspecified", 1]]);
    expect(bySide[0]!.winRate).toBe(0.5);
    expect(bySide[0]!.totalPnl).toBe(60);
    expect(bySide[1]!.withPnl).toBe(1);
    expect(bySide[1]!.winRate).toBe(1);
  });

  it("export carries the side table; panel renders the group", () => {
    expect(journalExportText(entries)).toContain("By side");
    render(<NinjaJournalReview entries={entries} />);
    expect(screen.getByRole("heading", { name: "By side" })).toBeTruthy();
  });
});
