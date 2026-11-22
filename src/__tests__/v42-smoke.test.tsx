import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ISeriesApi, LogicalRange } from "lightweight-charts";
import { describe, expect, it, vi } from "vitest";
import { MobileAccountBar, MobileTradingPanel } from "../components/MobileTradingPanel.tsx";
import { isLoadMoreEligible, type LoadMoreState } from "../pages/trading/chart-history.ts";
import type { NewsOverlayConfig } from "../pages/trading/constants.ts";
import { NewsOverlay } from "../pages/trading/NewsOverlay.tsx";

/**
 * v42 bundle B (audit F3): a first smoke layer over the terminal UI files
 * that change most and were previously at ~0% unit coverage — the mobile
 * order ticket, the news overlay, and the chart history loader's pure
 * eligibility logic. Behaviour assertions, not snapshots.
 */

describe("chart-history load-more eligibility", () => {
  const baseState: LoadMoreState = {
    loading: false,
    noMoreData: false,
    lastFetchedBeforeMs: 0,
    fetchFromMs: 0,
    emptyWindows: 0,
  };
  const fakeSeries = (barsBefore: number, oldestTime = 1_700_000_000) =>
    ({
      barsInLogicalRange: () => ({ barsBefore, barsAfter: 10 }),
      data: () => [{ time: oldestTime }],
    }) as unknown as ISeriesApi<"Candlestick">;
  const range = { from: 0, to: 100 } as LogicalRange;

  it("is eligible at the left edge when nothing has been fetched yet", () => {
    expect(isLoadMoreEligible(baseState, fakeSeries(10), range)).toBe(true);
  });

  it("is not eligible while loading or when the dataset is exhausted", () => {
    expect(isLoadMoreEligible({ ...baseState, loading: true }, fakeSeries(10), range)).toBe(false);
    expect(isLoadMoreEligible({ ...baseState, noMoreData: true }, fakeSeries(10), range)).toBe(false);
  });

  it("is not eligible while enough bars remain before the visible range", () => {
    expect(isLoadMoreEligible(baseState, fakeSeries(25), range)).toBe(false);
  });

  it("a shifted gap window is always eligible (weekend-gap probing)", () => {
    const state = { ...baseState, fetchFromMs: 123, lastFetchedBeforeMs: 1_700_000_000_000 };
    expect(isLoadMoreEligible(state, fakeSeries(10), range)).toBe(true);
  });

  it("is not eligible when the oldest bar was already fetched, and is when older data appeared", () => {
    const state = { ...baseState, lastFetchedBeforeMs: 1_700_000_000_000 };
    expect(isLoadMoreEligible(state, fakeSeries(10), range)).toBe(false);
    expect(isLoadMoreEligible(state, fakeSeries(10, 1_699_000_000), range)).toBe(true);
  });
});

describe("MobileTradingPanel", () => {
  const baseProps = {
    symbol: "BTCUSD",
    bid: 100.25,
    ask: 100.35,
    accountBalance: 10_000,
    positions: [],
    onPlaceOrder: vi.fn(),
  };

  it("places a market BUY with the token-styled action buttons", async () => {
    const onPlaceOrder = vi.fn();
    render(<MobileTradingPanel {...baseProps} onPlaceOrder={onPlaceOrder} />);
    const buy = screen.getByRole("button", { name: /BUY/ });
    const sell = screen.getByRole("button", { name: /SELL/ });
    expect(buy.className).toContain("bg-buy");
    expect(sell.className).toContain("bg-sell");
    await userEvent.click(buy);
    expect(onPlaceOrder).toHaveBeenCalledWith(expect.objectContaining({ side: "BUY", symbol: "BTCUSD", type: "MARKET" }));
  });

  it("a blocked reason disables both actions and is announced", () => {
    render(<MobileTradingPanel {...baseProps} orderBlockedReason="Market is closed" />);
    expect(screen.getByRole("button", { name: /BUY/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /SELL/ })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Market is closed");
  });

  it("the LIMIT order type reveals its price input", async () => {
    render(<MobileTradingPanel {...baseProps} />);
    expect(screen.queryByLabelText("Limit Price")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "LIMIT" }));
    expect(screen.getByLabelText("Limit Price")).toBeInTheDocument();
  });

  it("the positions tab renders P&L with buy/sell token colours", async () => {
    const positions = [
      {
        id: "p1",
        symbol: "BTCUSD",
        side: "LONG" as const,
        quantity: 0.5,
        entryPrice: 90,
        currentPrice: 100.25,
        pnl: 12.5,
      },
    ];
    render(<MobileTradingPanel {...baseProps} positions={positions} />);
    await userEvent.click(screen.getByRole("button", { name: "Positions (1)" }));
    // The total-P&L bar and the position card both show the figure.
    const figures = screen.getAllByText("+$12.50");
    expect(figures.length).toBe(2);
    expect(figures.some((el) => el.className.includes("text-buy"))).toBe(true);
    expect(screen.getByText("BUY").className).toContain("bg-buy/20");
  });

  it("MobileAccountBar renders the account figures", () => {
    render(<MobileAccountBar balance={1000} equity={1010} margin={50} pnl={10} />);
    expect(screen.getByText("$1,000")).toBeInTheDocument();
    expect(screen.getByText("+$10.00")).toBeInTheDocument();
  });
});

describe("NewsOverlay", () => {
  const config: NewsOverlayConfig = {
    enabled: true,
    lineColor: "#ffffff",
    showPast: true,
    showFuture: true,
    showHigh: true,
    showMedium: true,
    showLow: true,
  };
  const overlayProps = {
    newsConfig: config,
    setNewsConfig: vi.fn(),
    showNewsConfigDialog: false,
    setShowNewsConfigDialog: vi.fn(),
    setNewsPopup: vi.fn(),
    pipDigits: 5,
    containerRef: { current: null },
  };

  it("renders a high-impact popup on token surfaces with the sell impact badge", () => {
    const popup = {
      event: {
        id: "e1",
        time: "2026-11-22T13:30:00Z",
        currency: "USD",
        impact: "high" as const,
        event: "CPI y/y",
        country: "US",
        forecast: "3.1%",
        previous: "3.0%",
      },
      x: 120,
      y: 120,
    };
    const { container } = render(<NewsOverlay {...overlayProps} newsPopup={popup} />);
    expect(screen.getByText("CPI y/y")).toBeInTheDocument();
    const badge = screen.getByText("HIGH");
    expect(badge.className).toContain("bg-sell/15");
    expect(badge.className).toContain("text-sell");
    expect(container.querySelector(".bg-card")).not.toBeNull();
  });

  it("renders no popup when none is selected, but keeps the News button", () => {
    render(<NewsOverlay {...overlayProps} newsPopup={null} />);
    expect(screen.queryByText("CPI y/y")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /News/ })).toBeInTheDocument();
  });
});
