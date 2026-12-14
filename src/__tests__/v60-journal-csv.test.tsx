import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NinjaJournalReview } from "../NinjaJournalReview.tsx";
import { journalExportCsv } from "../lib/journal-review.ts";
import * as workspace from "../ninja-workspace.ts";
import type { JournalEntry } from "../ninja-workspace.ts";

/** v60 bundle B: journal CSV export (RFC 4180 quoting). */

const entry = (patch: Partial<JournalEntry>): JournalEntry => ({
  id: Math.random().toString(36).slice(2), accountId: "a1", tags: [], notes: "", createdAt: "2026-12-01T10:00:00.000Z", ...patch,
});

describe("journalExportCsv (v60)", () => {
  it("header + one row per entry, quotes commas/quotes/newlines, blanks for absent", () => {
    const csv = journalExportCsv([
      entry({ id: "e1", symbolName: "BTCUSD", side: "long", pnl: 42, tags: ["scalp", "news"], notes: 'said "go", then\nleft' }),
      entry({ id: "e2", symbolName: "ETHUSD" }),
    ]);
    const lines = csv.split("\n");
    expect(lines[0]).toBe("createdAt,symbolName,side,entryPrice,exitPrice,pnl,setupType,emotion,rating,tags,notes");
    expect(csv).toContain('"said ""go"", then\nleft"');
    expect(lines.at(-2)).toContain("ETHUSD,,,,,,,,,");
    expect(csv.endsWith("\n")).toBe(true);
  });

  it("panel CSV button downloads the shown entries as csv", () => {
    const spy = vi.spyOn(workspace, "downloadText").mockImplementation(() => {});
    render(<NinjaJournalReview entries={[entry({ id: "e1", symbolName: "BTCUSD" })]} />);
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(spy).toHaveBeenCalledWith("TradingNinjaPro-journal.csv", expect.stringContaining("BTCUSD"), "text/csv");
    spy.mockRestore();
  });
});
