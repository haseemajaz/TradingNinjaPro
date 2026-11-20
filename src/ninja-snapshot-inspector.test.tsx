import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { NinjaSnapshotInspector } from "./NinjaSnapshotInspector.tsx";
import { technicalSnapshot } from "./ninja-technical-snapshot.ts";
const now = 1_800_000_000_000;
const data = Array.from({ length: 75 }, (_, i) => ({ time: now / 1000 - (74 - i) * 3600, open: 100, high: 101, low: 99, close: 100, volume: 4 }));
const rows = [{ id: "BTCUSD", analysis: technicalSnapshot(data, "1h", now) }, { id: "ETHUSD", analysis: technicalSnapshot(data, "1h", now) }, { id: "ADAUSD", error: "Unavailable" }];
describe("research detail panel", () => {
  it("shows truthful zero-width and selected, stale or changed states", () => {
    const onSelect = vi.fn(); render(<NinjaSnapshotInspector rows={rows} selected="BTCUSD" onSelect={onSelect} timeframe="1h" demo staleNow changed />);
    expect(screen.getByText(/historical demo, shifted dates/)).toBeInTheDocument(); expect(screen.getByText(/snapshot is stale now/)).toBeInTheDocument(); expect(screen.getByText(/previous scan timeframe/)).toBeInTheDocument(); expect(screen.getAllByText("Unavailable").length).toBeGreaterThan(0); expect(screen.getByText("1.00×")).toBeInTheDocument(); expect(screen.getByText("Close vs SMA 20")).toBeInTheDocument(); expect(screen.getByText("Close vs SMA 20").parentElement).toHaveTextContent("0.00%"); expect(screen.getByText("20-bar return").parentElement).toHaveTextContent("0.00%"); expect(screen.getByText("20-bar log volatility").parentElement).toHaveTextContent("0.00%"); expect(screen.getByText("50.0%")).toBeInTheDocument();
    expect(screen.getByLabelText("Inspect pair")).toHaveValue("BTCUSD"); fireEvent.change(screen.getByLabelText("Inspect pair"), { target: { value: "ETHUSD" } }); expect(onSelect).toHaveBeenCalledWith("ETHUSD"); expect(screen.queryByRole("option", { name: "ADA/USDT" })).toBeNull(); cleanup();
  });
  it("labels a zero-width range unavailable without inventing a ratio", () => {
    const flat = data.map((c) => ({ ...c, high: 100, low: 100 }));
    render(<NinjaSnapshotInspector rows={[{ id: "BTCUSD", analysis: technicalSnapshot(flat, "1h", now) }]} selected="BTCUSD" onSelect={() => {}} timeframe="1h" demo={false} staleNow={false} changed={false} />);
    const range = screen.getByText("Position in 20-bar range").parentElement!;
    expect(range).toHaveTextContent("Unavailable"); expect(screen.getByText(/when their respective ranges have zero width/)).toBeInTheDocument(); cleanup();
  });
});

describe("underlying snapshot values", () => {
  it("distinguishes rounded threshold labels, small nonzero values and unavailable ratios", () => {
    const source = rows[0]!.analysis!;
    const a = { ...source, rsi: 29.9999999, priceVsSma20Percent: -0.000001, return20Percent: 0.000001, relativeVolume: null, bollingerPercentB: null, bollingerLower: 1e-10 };
    render(<NinjaSnapshotInspector rows={[{id:"BTCUSD", analysis:a}]} selected="BTCUSD" onSelect={() => {}} timeframe="1h" demo={false} staleNow={false} changed={false} />);
    expect(screen.getByText("Close vs SMA 20").parentElement).toHaveTextContent("-1.00e-6%");
    expect(screen.getByText("20-bar return").parentElement).toHaveTextContent("+1.00e-6%");
    expect(screen.getByText("Bollinger lower · 20, 2σ").parentElement).toHaveTextContent("1.00e-10");
    fireEvent.click(screen.getByText("View underlying numeric values"));
    const details = screen.getByText("View underlying numeric values").parentElement!;
    expect(details).toHaveTextContent("RSI 1429.9999999");
    expect(details).toHaveTextContent("Relative volume (×)Unavailable");
    expect(details).toHaveTextContent("Bollinger lower (USDT)1e-10");
    expect(details).toHaveTextContent("RSI filters and sorting"); cleanup();
  });
});

describe("history-length comparison", () => {
  it("explains signed values, scope, and limitations in a disclosure", () => {
    const a = { ...rows[0]!.analysis!, historySensitivity: { shortBars: 50, emaDifferencePercent: -0.000001, rsiDifferencePoints: 2 } };
    render(<NinjaSnapshotInspector rows={[{id:"BTCUSD",analysis:a}]} selected="BTCUSD" onSelect={() => {}} timeframe="1h" demo={false} staleNow={false} changed={false} />);
    fireEvent.click(screen.getByText("Check sensitivity to history length"));
    const detail = screen.getByText("Check sensitivity to history length").parentElement!;
    expect(detail).toHaveTextContent("74 completed bars"); expect(detail).toHaveTextContent("-1.00e-6%");
    expect(detail).toHaveTextContent("+2.000 points"); expect(detail).toHaveTextContent("not accuracy, convergence or a trading signal"); cleanup();
  });
  it("explains why no comparison is available with 50 bars", () => {
    const a = technicalSnapshot(data.slice(-51), "1h", now);
    render(<NinjaSnapshotInspector rows={[{id:"BTCUSD",analysis:a}]} selected="BTCUSD" onSelect={() => {}} timeframe="1h" demo={false} staleNow={false} changed={false} />);
    expect(screen.getByText(/more than 50 completed bars/)).toBeInTheDocument(); cleanup();
  });
});
