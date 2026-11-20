import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { NinjaAlerts } from "./NinjaAlerts.tsx";
import { alertPrice } from "./ninja-alerts.ts";
import { defaultWorkspace, type PriceAlert, type Workspace } from "./ninja-workspace.ts";

const fired: PriceAlert = { id: "a", asset: "BTCUSD", direction: "above", threshold: 1e-10, createdAt: "2025-01-01T00:00:00.000Z", firedAt: "2025-01-02T00:00:00.000Z", firedPrice: 1e-9 };
const armed: PriceAlert = { ...fired, id: "b", direction: "below", threshold: 2, firedAt: null, firedPrice: null };
function Harness({ fail = false }: { fail?: boolean }) {
  const [workspace, setWorkspace] = useState<Workspace>({ ...defaultWorkspace(), alerts: [fired, armed] });
  return <NinjaAlerts workspace={workspace} demo onUpdate={(w) => { if (fail) return false; setWorkspace(w); return true; }} />;
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe("price alert review", () => {
  it("retains small prices and shows filter counts without implying feed health", () => {
    expect(Number(alertPrice(Number.MIN_VALUE))).toBe(Number.MIN_VALUE);
    render(<Harness />);
    expect(screen.getByText(/Midpoint at or above/)).toHaveTextContent("1e-10 USDT");
    expect(within(screen.getByRole("list")).getByText(/Observed/)).toHaveTextContent("1e-9 USDT");
    expect(screen.getByLabelText("Price alert overview")).toHaveTextContent("Saved2 / 100Armed1Triggered1");
    fireEvent.change(screen.getByLabelText("Show alerts"), { target: { value: "armed" } });
    expect(screen.getByText("1 shown")).toBeInTheDocument();
    expect(within(screen.getByRole("list")).queryByText(/Observed/)).toBeNull();
    expect(screen.getByText(/do not confirm a working feed/)).toBeInTheDocument();
  });
  it("requires confirmation to clear a trigger, re-arms, and does not mutate the other alert", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<Harness />);
    const button = screen.getByRole("button", { name: /Re-arm alert/ });
    fireEvent.click(button); expect(within(screen.getByRole("list")).getByText(/Observed/)).toBeInTheDocument();
    fireEvent.click(button); expect(confirm).toHaveBeenCalledTimes(2);
    expect(within(screen.getByRole("list")).queryByText(/Observed/)).toBeNull();
    expect(screen.getByLabelText("Price alert overview")).toHaveTextContent("Armed2Triggered0");
    expect(screen.getByRole("status")).toHaveTextContent("may trigger again");
    const list = screen.getByRole("list"); expect(within(list).getAllByText(/Waiting for a fresh/)).toHaveLength(2);
  });
  it("retains the trigger on save failure and handles empty filtered results", () => {
    vi.spyOn(window, "confirm").mockReturnValue(true); render(<Harness fail />);
    fireEvent.click(screen.getByRole("button", { name: /Re-arm alert/ }));
    expect(within(screen.getByRole("list")).getByText(/Observed/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("previous trigger was kept");
    fireEvent.click(screen.getAllByRole("button", { name: /Delete alert/ })[0]!);
    expect(screen.getByRole("status")).toHaveTextContent("could not be deleted");
  });
  it("validates inputs, restores all filter after adding, and deletes alerts", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Show alerts"), { target: { value: "triggered" } });
    fireEvent.click(screen.getByRole("button", { name: "Add alert" }));
    expect(screen.getByRole("status")).toHaveTextContent("Enter a positive price");
    fireEvent.change(screen.getByLabelText("Midpoint price (USDT)"), { target: { value: "1e-11" } });
    fireEvent.click(screen.getByRole("button", { name: "Add alert" }));
    expect(screen.getByLabelText("Show alerts")).toHaveValue("all");
    expect(screen.getByText("1e-11 USDT")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Delete alert BTC\/USDT at or above 1e-11/ }));
    expect(screen.queryByText("1e-11 USDT")).toBeNull();
    fireEvent.change(screen.getByLabelText("Show alerts"), { target: { value: "armed" } });
    fireEvent.click(screen.getByRole("button", { name: /Delete alert BTC\/USDT at or below 2/ }));
    expect(screen.getByText("No alerts match this filter.")).toBeInTheDocument();
  });
});
