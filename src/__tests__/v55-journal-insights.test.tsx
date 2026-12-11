import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NinjaJournalReview } from "../NinjaJournalReview.tsx";
import { journalExportText, journalInsights, journalInsightsText } from "../lib/journal-review.ts";
import type { JournalEntry } from "../ninja-workspace.ts";

/**
 * v55 bundles B+C: journal insights by rating and instrument (the
 * groupings verified absent in the v55 audit), and the insight tables
 * appended to the filtered text export. Same honesty rules as v52:
 * entries without a P&L count in group size, never in denominators.
 */

const entry = (patch: Partial<JournalEntry>): JournalEntry => ({
  id: Math.random().toString(36).slice(2), accountId: "a1", tags: [], notes: "", createdAt: "2026-12-01T10:00:00.000Z", ...patch,
});

const entries: JournalEntry[] = [
  entry({ id: "e1", symbolName: "BTCUSD", rating: 5, pnl: 120 }),
  entry({ id: "e2", symbolName: "BTCUSD", rating: 5, pnl: -40 }),
  entry({ id: "e3", symbolName: "ETHUSD", rating: 2, pnl: -10 }),
  entry({ id: "e4", symbolName: "ETHUSD", rating: 0 }),
  entry({ id: "e5", symbolName: "XAUUSD", pnl: 30 }),
  entry({ id: "e6", rating: 3, pnl: 0 }),
];

describe("journalInsights by rating (v55)", () => {
  it("groups 5/5..0/5 with Unspecified last, P&L denominators honest", () => {
    const { byRating } = journalInsights(entries);
    expect(byRating.map((g) => g.label)).toEqual(["5/5", "3/5", "2/5", "0/5", "Unspecified"]);
    const five = byRating[0]!;
    expect(five.entries).toBe(2);
    expect(five.withPnl).toBe(2);
    expect(five.winRate).toBe(0.5);
    expect(five.avgPnl).toBe(40);
    expect(five.totalPnl).toBe(80);
    const zero = byRating[3]!;
    expect(zero.entries).toBe(1);
    expect(zero.withPnl).toBe(0);
    expect(zero.winRate).toBeNull();
    const breakeven = byRating[1]!;
    expect(breakeven.withPnl).toBe(1);
    expect(breakeven.winRate).toBe(0);
  });
});

describe("journalInsights by instrument (v55)", () => {
  it("groups by symbol, missing symbol under Unspecified", () => {
    const { bySymbol } = journalInsights(entries);
    expect(bySymbol.map((g) => [g.label, g.entries])).toEqual([["BTCUSD", 2], ["ETHUSD", 2], ["Unspecified", 1], ["XAUUSD", 1]]);
    expect(bySymbol[0]!.totalPnl).toBe(80);
    expect(bySymbol[1]!.withPnl).toBe(1);
  });
});

describe("insights export (v55)", () => {
  it("journalInsightsText renders all four tables with honest no-P&L lines", () => {
    const text = journalInsightsText(entries);
    expect(text).toContain("By rating");
    expect(text).toContain("5/5: 2 entries · Win rate 50% · Avg P&L 40.00 · Total P&L 80.00");
    expect(text).toContain("0/5: 1 entry · No P&L recorded");
    expect(text).toContain("By instrument");
    expect(text).toContain("BTCUSD: 2 entries");
  });

  it("journalExportText appends the insights for exactly the exported set", () => {
    const text = journalExportText(entries.slice(0, 2));
    expect(text).toContain("TradingNinjaPro journal export — 2 entries");
    expect(text).toContain("Journal insights (for the entries above)");
    expect(text).toContain("5/5: 2 entries");
    expect(text).not.toContain("ETHUSD: 2 entries");
  });

  it("empty export carries no insights block", () => {
    expect(journalExportText([])).not.toContain("Journal insights");
  });
});

describe("journal panel (v55)", () => {
  it("renders By rating and By instrument groups", () => {
    render(<NinjaJournalReview entries={entries} />);
    expect(screen.getByRole("heading", { name: "By rating" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "By instrument" })).toBeTruthy();
    expect(screen.getByText("5/5")).toBeTruthy();
  });
});
