import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, renderHook, screen, within } from "@testing-library/react";
import { createDemoAdapter } from "./adapter/demo.ts";
import type { LocalSession } from "./ninja-session.ts";
import { completedRsi, indicatorAlertIdentity, indicatorStatusForAlert, useIndicatorAlerts } from "./ninja-indicator-alerts.ts";
import { NinjaIndicatorAlerts } from "./NinjaIndicatorAlerts.tsx";
import { defaultWorkspace, type IndicatorAlert } from "./ninja-workspace.ts";

const now = 1_700_000_000_000;
const bars = () => Array.from({ length: 100 }, (_, i) => ({ time: Math.floor(now / 1000) - (100 - i) * 3600, open: 100 + i, high: 101 + i, low: 99 + i, close: 100 + i, volume: 1 }));
const alert = (id = "a"): IndicatorAlert => ({ id, asset: "BTCUSD", timeframe: "1h", direction: "above", threshold: 70, createdAt: "2023-01-01T00:00:00.000Z", firedAt: null, firedValue: null, firedBar: null });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe("RSI monitoring safety", () => {
  it("rejects malformed OHLCV rather than calculating from invalid candles", () => {
    for (const patch of [{ high: 1 }, { low: 200 }, { open: NaN }, { volume: -1 }, { volume: Infinity }]) {
      const data = bars(); data[50] = { ...data[50]!, ...patch }; expect(() => completedRsi(data, "1h", now)).toThrow(/Invalid/);
    }
    const data = bars(); data[20] = null as unknown as typeof data[number]; expect(() => completedRsi(data, "1h", now)).toThrow(/Invalid/);
    const missingVolume = bars().map(({ volume: _volume, ...bar }) => bar); expect(completedRsi(missingVolume, "1h", now).value).toBe(100);
  });
  it("does not apply an in-flight reading to an edited or newly armed alert", async () => {
    vi.useFakeTimers(); vi.setSystemTime(now); let resolve!: (v: ReturnType<typeof bars>) => void;
    let workspace = { ...defaultWorkspace(), indicatorAlerts: [alert()] };
    const updateWorkspace = vi.fn((w: typeof workspace) => { workspace = w; });
    const session = { getState: () => ({ status: "ready", workspace }), updateWorkspace } as unknown as LocalSession;
    const adapter = createDemoAdapter(); adapter.marketData.getCandles = vi.fn(() => new Promise<ReturnType<typeof bars>>((r) => { resolve = r; }));
    const { result } = renderHook(() => useIndicatorAlerts(session, adapter));
    workspace = { ...workspace, indicatorAlerts: [{ ...alert(), threshold: 80 }, alert("new")] };
    await act(async () => { resolve(bars()); await Promise.resolve(); });
    expect(updateWorkspace).not.toHaveBeenCalled();
    expect(indicatorStatusForAlert(result.current, workspace.indicatorAlerts[0]!)).toBeUndefined();
    expect(indicatorStatusForAlert(result.current, workspace.indicatorAlerts[1]!)).toBeUndefined();
    expect(indicatorStatusForAlert(result.current, alert())?.value).toBe(100);
  });
  it("pauses when browser reports offline and discards a result if it goes offline mid-check", async () => {
    vi.useFakeTimers(); vi.setSystemTime(now); let online = false;
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
    let resolve!: (v: ReturnType<typeof bars>) => void;
    const workspace = { ...defaultWorkspace(), indicatorAlerts: [alert()] }; const updateWorkspace = vi.fn();
    const session = { getState: () => ({ status: "ready", workspace }), updateWorkspace } as unknown as LocalSession;
    const adapter = createDemoAdapter(); const get = vi.fn(() => new Promise<ReturnType<typeof bars>>((r) => { resolve = r; })); adapter.marketData.getCandles = get;
    const { result } = renderHook(() => useIndicatorAlerts(session, adapter));
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); }); expect(get).not.toHaveBeenCalled();
    online = true; await act(async () => { await vi.advanceTimersByTimeAsync(5000); }); expect(get).toHaveBeenCalledTimes(1);
    online = false; await act(async () => { resolve(bars()); await Promise.resolve(); });
    expect(updateWorkspace).not.toHaveBeenCalled(); expect(result.current["BTCUSD:1h"]?.error).toMatch(/discarded/);
  });
  it("times out, advances another group, caps pending work and ignores late data", async () => {
    vi.useFakeTimers(); vi.setSystemTime(now);
    const resolves: Record<string, (v: ReturnType<typeof bars>) => void> = {};
    let workspace = { ...defaultWorkspace(), indicatorAlerts: [alert(), { ...alert("b"), asset: "ETHUSD" }, { ...alert("c"), asset: "SOLUSD" }] };
    const updateWorkspace = vi.fn((w: typeof workspace) => { workspace = w; });
    const session = { getState: () => ({ status: "ready", workspace }), updateWorkspace } as unknown as LocalSession;
    const adapter = createDemoAdapter();
    const get = vi.fn(({ symbol }: { symbol: string }) => new Promise<ReturnType<typeof bars>>((r) => { resolves[symbol] = r; })); adapter.marketData.getCandles = get;
    const { result } = renderHook(() => useIndicatorAlerts(session, adapter));
    expect(get).toHaveBeenCalledTimes(1); expect(result.current["BTCUSD:1h"]?.pending).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(result.current["BTCUSD:1h"]?.error).toMatch(/timed out/); expect(updateWorkspace).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(get).toHaveBeenCalledTimes(2); expect(result.current["BTCUSD:1h"]?.waiting).toMatch(/still pending/);
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    expect(result.current["SOLUSD:1h"]?.waiting).toMatch(/request slot/); expect(get).toHaveBeenCalledTimes(2);
    await act(async () => { resolves.BTCUSD!(bars()); await Promise.resolve(); });
    expect(updateWorkspace).not.toHaveBeenCalled(); // late BTC result never fires
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(get).toHaveBeenCalledTimes(3); expect(get.mock.calls[2]![0].symbol).toBe("SOLUSD");
    await act(async () => { resolves.SOLUSD!(bars()); await Promise.resolve(); });
    expect(workspace.indicatorAlerts[2]?.firedValue).toBe(100);
    expect(workspace.indicatorAlerts[0]?.firedAt).toBeNull();
  });
  it("keeps request guards across same-adapter effect restarts", async () => {
    vi.useFakeTimers(); vi.setSystemTime(now);
    const resolves: Record<string, (v: ReturnType<typeof bars>) => void> = {};
    const workspace = { ...defaultWorkspace(), indicatorAlerts: [alert(), { ...alert("b"), asset: "ETHUSD" }, { ...alert("c"), asset: "SOLUSD" }] };
    const updateWorkspace = vi.fn();
    const session = { getState: () => ({ status: "ready", workspace }), updateWorkspace } as unknown as LocalSession;
    const otherSession = { ...session } as LocalSession;
    const adapter = createDemoAdapter(); const get = vi.fn(({ symbol }: { symbol: string }) => new Promise<ReturnType<typeof bars>>((r) => { resolves[symbol] = r; })); adapter.marketData.getCandles = get;
    const { rerender } = renderHook(({ current }) => useIndicatorAlerts(current, adapter), { initialProps: { current: session } });
    rerender({ current: otherSession }); expect(get).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); }); expect(get).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(70_000); }); expect(get).toHaveBeenCalledTimes(2);
    await act(async () => { resolves.BTCUSD!(bars()); await Promise.resolve(); }); expect(updateWorkspace).not.toHaveBeenCalled();
  });
  it("drops a late response on adapter change and clears old-context statuses", async () => {
    vi.useFakeTimers(); vi.setSystemTime(now); let resolve!: (v: ReturnType<typeof bars>) => void;
    const workspace = { ...defaultWorkspace(), indicatorAlerts: [{ ...alert(), direction: "below" as const, threshold: 0 }] }; const updateWorkspace = vi.fn();
    const session = { getState: () => ({ status: "ready", workspace }), updateWorkspace } as unknown as LocalSession;
    const old = createDemoAdapter(); old.marketData.getCandles = vi.fn(() => new Promise<ReturnType<typeof bars>>((r) => { resolve = r; }));
    const next = createDemoAdapter(); next.marketData.getCandles = vi.fn(async () => bars());
    const { result, rerender } = renderHook(({ adapter }) => useIndicatorAlerts(session, adapter), { initialProps: { adapter: old } });
    rerender({ adapter: next }); await act(async () => { await Promise.resolve(); });
    expect(result.current["BTCUSD:1h"]?.value).toBe(100);
    await act(async () => { resolve(bars().map((b) => ({ ...b, close: b.open - 1 }))); await Promise.resolve(); });
    expect(result.current["BTCUSD:1h"]?.value).toBe(100); expect(updateWorkspace).not.toHaveBeenCalled();
    const third = createDemoAdapter(); third.marketData.getCandles = vi.fn(() => new Promise<ReturnType<typeof bars>>(() => {}));
    rerender({ adapter: third }); expect(result.current["BTCUSD:1h"]?.pending).toBe(true);
  });
  it("shows statuses only for the checked alert and separates totals", async () => {
    vi.useFakeTimers(); vi.setSystemTime(now);
    const a = alert(), b = alert("b"), c = { ...alert("c"), firedAt: new Date(now).toISOString(), firedValue: 70, firedBar: bars().at(-1)!.time };
    const workspace = { ...defaultWorkspace(), indicatorAlerts: [a, b, c] };
    const statuses = { "BTCUSD:1h": { checkedAt: now, checkedAlerts: [indicatorAlertIdentity(a)], value: 55, bar: bars().at(-1)!.time } };
    render(<NinjaIndicatorAlerts workspace={workspace} onUpdate={() => true} demo={true} statuses={statuses} />);
    const overview = screen.getByRole("region", { name: "RSI alert status" });
    expect(within(overview).getByText("Armed").nextElementSibling).toHaveTextContent("2");
    expect(within(overview).getByText("Triggered").nextElementSibling).toHaveTextContent("1");
    expect(within(overview).getByText("Awaiting check").nextElementSibling).toHaveTextContent("1");
    expect(screen.getAllByText(/Armed · last checked/)).toHaveLength(1); expect(screen.getAllByText("Armed · awaiting check")).toHaveLength(1);
    expect(within(overview).getByText("Reading stale now").nextElementSibling).toHaveTextContent("0");
    await act(async () => { await vi.advanceTimersByTimeAsync(3_600_000); });
    expect(within(overview).getByText("Reading stale now").nextElementSibling).toHaveTextContent("1");
    expect(screen.getByText(/reading stale now/)).toBeInTheDocument();
  });
});

describe("RSI monitoring status presentation", () => {
  it("counts waiting and failed alerts without counting fired alerts as needing attention", () => {
    const a = alert("a"), b = { ...alert("b"), asset: "ETHUSD" }, c = { ...alert("c"), asset: "SOLUSD", firedAt: new Date(now).toISOString(), firedValue: 70, firedBar: bars().at(-1)!.time };
    const workspace = { ...defaultWorkspace(), indicatorAlerts: [a, b, c] };
    const statuses = { "BTCUSD:1h": { checkedAt: now, checkedAlerts: [indicatorAlertIdentity(a)], waiting: "Waiting for an available request slot." }, "ETHUSD:1h": { checkedAt: now, checkedAlerts: [indicatorAlertIdentity(b)], error: "Check timed out." }, "SOLUSD:1h": { checkedAt: now, checkedAlerts: [indicatorAlertIdentity(c)], error: "Old error" } };
    render(<NinjaIndicatorAlerts workspace={workspace} onUpdate={() => true} demo={false} statuses={statuses} />);
    const overview = screen.getByRole("region", { name: "RSI alert status" });
    expect(within(overview).getByText("Needs attention").nextElementSibling).toHaveTextContent("2");
    expect(within(overview).getByText("Awaiting check").nextElementSibling).toHaveTextContent("1");
    expect(screen.getByText(/Waiting for an available request slot/)).toBeInTheDocument();
    expect(screen.getByText(/check failed.*Check timed out/)).toBeInTheDocument();
    expect(screen.getByText(/Timed-out requests are not cancelled/)).toBeInTheDocument();
  });
});
