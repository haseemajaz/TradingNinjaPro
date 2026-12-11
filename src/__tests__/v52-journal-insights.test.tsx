import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NinjaJournalReview } from "../NinjaJournalReview.tsx";
import { journalInsights } from "../lib/journal-review.ts";
import type { JournalEntry } from "../ninja-workspace.ts";

/**
 * v52 bundle D: journal insights — setup/emotion aggregation over the
 * metadata the journal has always recorded. Entries without a P&L are
 * counted in the group size but never in the P&L denominators.
 */

const entry = (patch: Partial<JournalEntry>): JournalEntry => ({
  id: Math.random().toString(36).slice(2), accountId: "a1", tags: [], notes: "", createdAt: "2026-11-20T10:00:00.000Z", ...patch,
});

const entries: JournalEntry[] = [
  entry({ id: "e1", symbolName: "BTCUSD", setupType: "Breakout", emotion: "calm", pnl: 100 }),
  entry({ id: "e2", symbolName: "BTCUSD", setupType: "Breakout", emotion: "calm", pnl: -50 }),
  entry({ id: "e3", symbolName: "ETHUSD", setupType: "Breakout", emotion: "rushed", pnl: 0 }),
  entry({ id: "e4", symbolName: "ETHUSD", setupType: "Range fade", emotion: "rushed" }),
  entry({ id: "e5", symbolName: "XAUUSD", pnl: 30 }),
];

describe("journalInsights", () => {
  it("aggregates by setup: counts, win rate over P&L carriers only, averages", () => {
    const { bySetup } = journalInsights(entries);
    expect(bySetup.map((g) => g.label)).toEqual(["Breakout", "Range fade", "Unspecified"]);
    const breakout = bySetup[0]!;
    expect(breakout.entries).toBe(3);
    expect(breakout.withPnl).toBe(3);
    expect(breakout.wins).toBe(1); // the breakeven entry is not a win
    expect(breakout.winRate).toBeCloseTo(1 / 3);
    expect(breakout.avgPnl).toBeCloseTo(50 / 3);
    expect(breakout.totalPnl).toBe(50);
    const fade = bySetup[1]!;
    expect(fade.entries).toBe(1);
    expect(fade.withPnl).toBe(0);
    expect(fade.winRate).toBeNull();
    expect(fade.avgPnl).toBeNull();
  });

  it("aggregates by emotion, grouping missing fields under Unspecified", () => {
    const { byEmotion } = journalInsights(entries);
    expect(byEmotion.map((g) => [g.label, g.entries])).toEqual([["calm", 2], ["rushed", 2], ["Unspecified", 1]]);
    expect(byEmotion[0]!.winRate).toBe(0.5);
    expect(byEmotion[0]!.avgPnl).toBe(25);
  });

  it("returns empty groups for no entries", () => {
    // v55 added byRating/bySymbol groupings; empty stays empty everywhere.
    expect(journalInsights([])).toEqual({ bySetup: [], byEmotion: [], byRating: [], bySymbol: [], byTag: [], bySide: [] });
  });
});

describe("NinjaJournalReview insights strip", () => {
  it("renders both groups with the computed figures", () => {
    render(<NinjaJournalReview entries={entries} />);
    expect(screen.getByText("By setup")).toBeTruthy();
    expect(screen.getByText("By emotion")).toBeTruthy();
    expect(screen.getByText(/Win rate 33% · Avg P&L 16\.67/)).toBeTruthy();
    expect(screen.getByText(/No P&L recorded/)).toBeTruthy();
  });

  it("shows no insights strip for an empty journal", () => {
    render(<NinjaJournalReview entries={[]} />);
    expect(screen.queryByText("By setup")).toBeNull();
  });
});
