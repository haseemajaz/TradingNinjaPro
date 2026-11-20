import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createDemoAdapter } from "./adapter/demo.ts";
import { NinjaBacktest } from "./NinjaBacktest.tsx";
import { newPlan } from "./ninja-workspace.ts";
const plan = { ...newPlan(), name: "Test setup", conditions: ["close-above-sma20"] as ("close-above-sma20")[] };
const oldBars = () => Array.from({ length: 40 }, (_, i) => ({ time: 1700000000 + i * 3600, open: 100, high: 101, low: 99, close: 100, volume: 1 }));
function setup(data: ReturnType<typeof oldBars>) {
  const adapter = createDemoAdapter(); adapter.marketData.getCandles = vi.fn(async () => data);
  render(<NinjaBacktest plans={[plan]} adapter={adapter} demo={false} />);
  fireEvent.change(screen.getByLabelText("Saved crypto plan"), { target: { value: plan.id } });
  fireEvent.click(screen.getByRole("button", { name: "Run backtest" }));
}
describe("backtest result safety", () => {
  it("warns about stale histories and clears prior results on input changes", async () => {
    setup(oldBars());
    expect(await screen.findByText(/Stale history:/)).toBeInTheDocument();
    expect(screen.getByText(/Small sample:/)).toBeInTheDocument();
    expect(screen.getByText(/No signals led/)).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Backtest result sections" });
    expect(within(nav).getByRole("link", {name: "Sample"})).toHaveAttribute("href", "#sample-review-title");
    expect(within(nav).queryByRole("link", {name: "Trade ledger"})).toBeNull();
    expect(within(nav).queryByRole("link", {name: "Outcomes"})).toBeNull();
    expect(screen.getByText("Win rate")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Fee per fill (%)"), { target: { value: "1" } });
    expect(screen.queryByText(/Stale history:/)).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Backtest result sections" })).toBeNull(); cleanup();
  });
  it("clears old results when the evaluation window changes and reports the new boundary", async () => {
    setup(oldBars());
    expect(await screen.findByText(/Stale history:/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Evaluation window"), { target: { value: "recent25" } });
    expect(screen.queryByText(/Stale history:/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Run backtest" }));
    expect(await screen.findByText(/10 evaluation bars · 30 earlier bars for warm-up/)).toBeInTheDocument();
    expect(screen.getByText(/Earlier bars warm indicators only/)).toBeInTheDocument();
    cleanup();
  });
  it("rejects invalid forming candles and future bars before filtering", async () => {
    const now = Math.floor(Date.now() / 1000);
    const data = oldBars().map((c, i) => ({ ...c, time: now - (39 - i) * 3600 }));
    data[39]!.high = 1; setup(data);
    expect(await screen.findByText(/invalid or unordered candles/)).toBeInTheDocument(); cleanup();
    const future = oldBars().map((c, i) => ({ ...c, time: now - (38 - i) * 3600 })); setup(future);
    expect(await screen.findByText(/future-dated candles/)).toBeInTheDocument(); cleanup();
  });
  it("rejects invalid timestamps instead of silently filtering them", async () => {
    const data = oldBars(); data[4]!.time = NaN; setup(data);
    expect(await screen.findByText(/invalid candle timestamp/)).toBeInTheDocument();
    expect(screen.queryByText("SIMULATION RESULTS")).toBeNull(); cleanup();
  });
});
