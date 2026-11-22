import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LazyPanel, PanelBoundary } from "../components/PanelBoundary.tsx";

/**
 * v44 bundle B (audit F5): a lazy panel whose chunk fails must degrade in
 * place — named fallback, working retry, siblings untouched — instead of
 * escalating to the shell boundary and replacing the whole view.
 */

function Bomb(): never {
  throw new Error("Failed to fetch dynamically imported module");
}

describe("PanelBoundary", () => {
  it("renders children when nothing throws", () => {
    render(
      <PanelBoundary label="Backtest" onRetry={() => {}}>
        <p>panel content</p>
      </PanelBoundary>,
    );
    expect(screen.getByText("panel content")).toBeTruthy();
  });

  it("contains a failure to the panel and reports the retry", async () => {
    const onRetry = vi.fn();
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <div>
        <p>sibling panel</p>
        <PanelBoundary label="Backtest" onRetry={onRetry}>
          <Bomb />
        </PanelBoundary>
      </div>,
    );
    expect(screen.getByText("sibling panel")).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("Backtest")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Retry loading this panel" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    consoleSpy.mockRestore();
  });
});

describe("LazyPanel retry loop", () => {
  it("re-imports on retry and renders the panel once the chunk arrives", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let attempts = 0;
    const load = () => {
      attempts += 1;
      if (attempts === 1) return Promise.reject(new Error("Failed to fetch dynamically imported module"));
      return Promise.resolve({ default: () => <p>backtest panel loaded</p> });
    };
    render(
      <LazyPanel label="Backtest" loadingFallback={<p>loading…</p>} load={load} panelProps={{}} />,
    );
    // First attempt fails: the panel degrades in place.
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText("backtest panel loaded")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Retry loading this panel" }));
    // Second attempt succeeds: the panel renders.
    expect(await screen.findByText("backtest panel loaded")).toBeTruthy();
    expect(attempts).toBe(2);
    consoleSpy.mockRestore();
  });
});
