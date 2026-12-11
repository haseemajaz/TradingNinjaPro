import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NinjaJournalReview } from "../NinjaJournalReview.tsx";
import { journalExportText, journalInsights } from "../lib/journal-review.ts";
import type { JournalEntry } from "../ninja-workspace.ts";

/**
 * v56 bundle A: journal insights by tag — multi-valued grouping (an
 * entry counts once per tag it carries), untagged under "Unspecified",
 * same P&L-denominator honesty as v52/v55.
 */

const entry = (patch: Partial<JournalEntry>): JournalEntry => ({
  id: Math.random().toString(36).slice(2), accountId: "a1", tags: [], notes: "", createdAt: "2026-12-01T10:00:00.000Z", ...patch,
});

const entries: JournalEntry[] = [
  entry({ id: "e1", tags: ["trend", "news"], pnl: 100 }),
  entry({ id: "e2", tags: ["trend"], pnl: -50 }),
  entry({ id: "e3", tags: ["news", "news", " "], pnl: 0 }),
  entry({ id: "e4", tags: [] }),
  entry({ id: "e5", tags: ["scalp"] }),
];

describe("journalInsights by tag (v56)", () => {
  it("counts an entry once per distinct tag, untagged under Unspecified", () => {
    const { byTag } = journalInsights(entries);
    expect(byTag.map((g) => [g.label, g.entries])).toEqual([["news", 2], ["trend", 2], ["scalp", 1], ["Unspecified", 1]]);
    const trend = byTag[1]!;
    expect(trend.withPnl).toBe(2);
    expect(trend.winRate).toBe(0.5);
    expect(trend.totalPnl).toBe(50);
    const scalp = byTag[2]!;
    expect(scalp.withPnl).toBe(0);
    expect(scalp.winRate).toBeNull();
  });

  it("export carries the tag table with the multi-count note", () => {
    const text = journalExportText(entries);
    expect(text).toContain("By tag (an entry counts once per tag it carries)");
    expect(text).toContain("trend: 2 entries");
  });

  it("panel renders the By tag group", () => {
    render(<NinjaJournalReview entries={entries} />);
    expect(screen.getByRole("heading", { name: "By tag" })).toBeTruthy();
  });
});
