import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NinjaJournalReview } from "../NinjaJournalReview.tsx";
import { filterJournalWindow } from "../lib/journal-review.ts";
import type { JournalEntry } from "../ninja-workspace.ts";

/** v58 bundle B: journal time-window filter (All / 30d / 90d). */

const NOW = Date.parse("2026-12-12T00:00:00.000Z");
const entry = (id: string, createdAt: string): JournalEntry => ({
  id, accountId: "a1", tags: [], notes: `note ${id}`, createdAt,
});

const entries = [
  entry("recent", "2026-12-10T10:00:00.000Z"),
  entry("month", "2026-11-20T10:00:00.000Z"),
  entry("old", "2026-08-01T10:00:00.000Z"),
  entry("bad", "not-a-date"),
];

describe("filterJournalWindow (v58)", () => {
  it("0 days keeps everything; windows cut by age; bad dates are kept", () => {
    expect(filterJournalWindow(entries, 0, NOW)).toHaveLength(4);
    expect(filterJournalWindow(entries, 30, NOW).map((e) => e.id)).toEqual(["recent", "month", "bad"]);
    expect(filterJournalWindow(entries, 90, NOW).map((e) => e.id)).toEqual(["recent", "month", "bad"]);
    expect(filterJournalWindow(entries, 7, NOW).map((e) => e.id)).toEqual(["recent", "bad"]);
  });

  it("panel period select narrows the shown entries", () => {
    render(<NinjaJournalReview entries={[entry("a", new Date().toISOString()), entry("b", "2020-01-01T00:00:00.000Z")]} />);
    expect(screen.getByRole("status").textContent).toContain("Showing 2 of 2");
    fireEvent.change(screen.getByLabelText("Period"), { target: { value: "30" } });
    expect(screen.getByRole("status").textContent).toContain("Showing 1 of 2");
  });
});
