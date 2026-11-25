import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RecoveryBoundary } from "../components/RecoveryBoundary.tsx";

/**
 * v46 bundle A (audit F1): the recovery screen's lazy components get
 * local, deterministic containment — a static fallback that can never
 * itself fail to load — instead of depending solely on main.tsx's
 * reload-once global chunk interceptor.
 */

function Bomb(): never {
  throw new Error("Failed to fetch dynamically imported module");
}

describe("RecoveryBoundary", () => {
  it("renders children when nothing throws", () => {
    render(
      <RecoveryBoundary label="Backup controls">
        <p>controls here</p>
      </RecoveryBoundary>,
    );
    expect(screen.getByText("controls here")).toBeTruthy();
  });

  it("contains a failure to its own block and leaves siblings standing", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <div>
        <p>recovery heading</p>
        <RecoveryBoundary label="The read-only copy">
          <Bomb />
        </RecoveryBoundary>
      </div>,
    );
    expect(screen.getByText("recovery heading")).toBeTruthy();
    expect(screen.getByText(/could not be loaded/)).toBeTruthy();
    expect(screen.getByText(/has not been changed/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reload this tab" })).toBeTruthy();
    consoleSpy.mockRestore();
  });
});
