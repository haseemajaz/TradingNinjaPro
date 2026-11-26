import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SessionHealth } from "../NinjaDashboard.tsx";
import type { LocalSession, LocalState } from "../ninja-session.ts";

/**
 * v47 bundle D: the session health strip assembles ownership,
 * persistence, record size and last-saved from the session's existing
 * surfaces — no new storage, no new plumbing.
 */

function fakeSession(overrides: Partial<LocalSession> = {}): LocalSession {
  return {
    storageInfo: async () => ({ persisted: true, usage: 12_000_000, quota: 100_000_000 }),
    storageUsage: () => ({ bytes: 420_000, otherBytes: 0, limit: 4_000_000 }),
    lastBackupExport: () => new Date().toISOString(),
    noteBackupExported: () => {},
    ...overrides,
  } as LocalSession;
}

const readyState = { status: "ready", message: "", workspace: null, savedAt: "2026-11-26T10:00:00.000Z" } as unknown as LocalState;

describe("SessionHealth", () => {
  it("renders all four facts for an owning tab", async () => {
    render(<SessionHealth session={fakeSession()} state={readyState} />);
    expect(screen.getByText("This tab owns the account")).toBeTruthy();
    expect(await screen.findByText("Durable storage granted")).toBeTruthy();
    expect(screen.getByText("~0.42 MB of 4 MB")).toBeTruthy();
    expect(screen.getByText("Last saved")).toBeTruthy();
  });

  it("names the busy state plainly and shows no size before a record exists", async () => {
    const session = fakeSession({ storageUsage: () => ({ bytes: 0, otherBytes: 0, limit: 4_000_000 }) });
    render(<SessionHealth session={session} state={{ ...readyState, status: "busy", savedAt: null } as LocalState} />);
    expect(screen.getByText("Another tab owns the account")).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy();
    expect(screen.getByText("Not yet")).toBeTruthy();
  });
});
