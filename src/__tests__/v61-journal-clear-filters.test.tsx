import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NinjaJournalReview } from "../NinjaJournalReview.tsx";
import type { JournalEntry } from "../ninja-workspace.ts";

/** v61 bundle B: journal "Clear filters" resets search/instrument/period. */

const entry = (id: string, symbol: string, createdAt: string): JournalEntry => ({
  id, accountId: "a1", tags: [], notes: `note ${id}`, symbolName: symbol, createdAt,
});

describe("Clear filters (v61)", () => {
  it("is disabled with no filters, and resets all three when clicked", () => {
    render(<NinjaJournalReview entries={[
      entry("a", "BTCUSD", new Date().toISOString()),
      entry("b", "ETHUSD", "2020-01-01T00:00:00.000Z"),
    ]} />);
    const clear = screen.getByRole("button", { name: "Clear filters" });
    expect(clear).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Period"), { target: { value: "30" } });
    expect(screen.getByRole("status").textContent).toContain("Showing 1 of 2");
    expect(clear).toBeEnabled();
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "zzz-no-match" } });
    expect(screen.getByRole("status").textContent).toContain("Showing 0 of 2");
    fireEvent.click(clear);
    expect(screen.getByRole("status").textContent).toContain("Showing 2 of 2");
    expect(screen.getByLabelText("Search")).toHaveValue("");
    expect(screen.getByLabelText("Period")).toHaveValue("0");
    expect(clear).toBeDisabled();
  });
});
