import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MobileTradingPanel } from "./components/MobileTradingPanel.tsx";

describe("mobile trading ticket", () => {
  it("passes the stop trigger as stopPrice, not a limit price", () => {
    const submit = vi.fn();
    render(<MobileTradingPanel symbol="BTCUSD" bid={100} ask={101} positions={[]} onPlaceOrder={submit} />);
    fireEvent.click(screen.getByRole("button", { name: "STOP" }));
    fireEvent.change(screen.getByPlaceholderText("100.00000"), { target: { value: "105" } });
    fireEvent.click(screen.getByRole("button", { name: /BUY/ }));
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ symbol: "BTCUSD", type: "STOP", stopPrice: 105, price: undefined }));
  });
  it("disables both order actions when the selected pair is unavailable", () => {
    const submit = vi.fn();
    render(<MobileTradingPanel symbol="BTCUSD" displaySymbol="BTC/USDT" orderBlockedReason="Wait for a fresh pair quote." positions={[]} onPlaceOrder={submit} />);
    expect(screen.getByText("BTC/USDT")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /BUY/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /SELL/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /BUY/ }));
    expect(submit).not.toHaveBeenCalled();
  });
});
