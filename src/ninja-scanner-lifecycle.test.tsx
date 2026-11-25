// v46 (F7): the render/async tests in this file run full backtests in jsdom and
// timed out at the 5s default under parallel load — they carry explicit 30s
// timeouts, the treatment the candles bundle test got in v42.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createDemoAdapter } from "./adapter/demo.ts";
import { CryptoScanner } from "./NinjaDashboard.tsx";
import { defaultScannerSettings } from "./ninja-workspace.ts";

const candles = () => { const now = Math.floor(Date.now() / 1000); return Array.from({ length: 80 }, (_, i) => ({ time: now - (80 - i) * 3600, open: 100, high: 101, low: 99, close: 100, volume: 1 })); };
const flush = async () => { await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); }); };
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("scanner lifecycle", () => {
  it("shows partial results on timeout, blocks overlapping raw requests, and ignores late completion", { timeout: 30_000 }, async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-16T12:00:00Z"));
    const adapter = createDemoAdapter(); const bars = candles();
    let complete!: (value: typeof bars) => void;
    const pending = new Promise<typeof bars>((resolve) => { complete = resolve; });
    const get = vi.fn(({ symbol }: { symbol: string }) => symbol === "ADAUSD" ? pending : Promise.resolve(bars));
    adapter.marketData.getCandles = get;
    const component = () => <CryptoScanner adapter={adapter} demo={false} onOpen={() => {}} settings={defaultScannerSettings()} onSettings={() => {}} />;
    const view = render(component()); fireEvent.click(screen.getByRole("button", { name: "Scan 6 pairs" })); await flush();
    expect(get).toHaveBeenCalledTimes(6);
    await act(async () => { vi.advanceTimersByTime(15_000); }); await flush();
    expect(screen.getByText(/Timed out after 15 seconds/)).toBeInTheDocument();
    const coverage = screen.getByRole("region", { name: "What this snapshot includes" });
    expect(within(coverage).getByText("5", { exact: false })).toBeInTheDocument();
    expect(within(coverage).getByText("Unavailable").nextElementSibling).toHaveTextContent("1");
    view.unmount(); render(component());
    await act(async () => { vi.advanceTimersByTime(60_000); });
    fireEvent.click(screen.getByRole("button", { name: "Scan 6 pairs" }));
    expect(screen.getByText(/Earlier scan requests are still pending/)).toBeInTheDocument(); expect(get).toHaveBeenCalledTimes(6);
    await act(async () => { complete(bars); }); await flush();
    expect(screen.queryByText(/Last scan:/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Scan 6 pairs" })); await flush();
    expect(get).toHaveBeenCalledTimes(12); expect(screen.getByText(/Last scan:/)).toBeInTheDocument();
  });
  it("keeps timed-out results stable when a provider later rejects", { timeout: 30_000 }, async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-16T12:00:00Z"));
    const adapter = createDemoAdapter(); const bars = candles(); let fail!: (reason: Error) => void;
    const pending = new Promise<typeof bars>((_, reject) => { fail = reject; });
    adapter.marketData.getCandles = vi.fn(({ symbol }: { symbol: string }) => symbol === "ADAUSD" ? pending : Promise.resolve(bars));
    render(<CryptoScanner adapter={adapter} demo={false} onOpen={() => {}} settings={defaultScannerSettings()} onSettings={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan 6 pairs" })); await flush();
    await act(async () => { vi.advanceTimersByTime(15_000); }); await flush();
    expect(screen.getByText(/Timed out after 15 seconds/)).toBeInTheDocument();
    await act(async () => { fail(new Error("late failure")); }); await flush();
    expect(screen.getByText(/Timed out after 15 seconds/)).toBeInTheDocument();
    expect(screen.queryByText(/late failure/)).not.toBeInTheDocument();
  });
  it("discards results and pending completions when the data mode or adapter changes", { timeout: 30_000 }, async () => {
    const adapter = createDemoAdapter(); let complete!: (value: ReturnType<typeof candles>) => void;
    const pending = new Promise<ReturnType<typeof candles>>((resolve) => { complete = resolve; });
    adapter.marketData.getCandles = vi.fn(() => pending);
    const component = (demo: boolean) => <CryptoScanner adapter={adapter} demo={demo} onOpen={() => {}} settings={defaultScannerSettings()} onSettings={() => {}} />;
    const view = render(component(false)); fireEvent.click(screen.getByRole("button", { name: "Scan 6 pairs" })); await flush();
    view.rerender(component(true)); expect(screen.getByText(/Data source changed/)).toBeInTheDocument();
    await act(async () => { complete(candles()); }); await flush();
    expect(screen.queryByText(/Last scan:/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Export all snapshot/ })).not.toBeInTheDocument();
    const second = createDemoAdapter(); second.marketData.getCandles = vi.fn(async () => candles());
    view.rerender(<CryptoScanner adapter={second} demo={true} onOpen={() => {}} settings={defaultScannerSettings()} onSettings={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan 6 pairs" })); await flush();
    expect(screen.getByText(/Last scan:/)).toBeInTheDocument();
    view.rerender(component(false));
    expect(screen.queryByText(/Last scan:/)).not.toBeInTheDocument(); expect(screen.queryByRole("button", { name: /Export all snapshot/ })).not.toBeInTheDocument();
  });
});
