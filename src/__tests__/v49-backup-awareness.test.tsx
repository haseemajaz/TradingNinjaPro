import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SessionHealth } from "../NinjaDashboard.tsx";
import { backupAgeLabel, backupDue, type LocalSession, type LocalState } from "../ninja-session.ts";

/**
 * v49 bundle 1: backup-export awareness. The due rule and the age label
 * are pure and pinned here; the strip renders them from the session's
 * side-key timestamp.
 */

const NOW = new Date("2026-11-26T12:00:00.000Z");
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 24 * 60 * 60 * 1000).toISOString();

describe("backupDue", () => {
  it("is not due before anything has been saved", () => {
    expect(backupDue(null, null, NOW)).toBe(false);
  });
  it("is due when a saved account has never been exported", () => {
    expect(backupDue(null, daysAgo(0), NOW)).toBe(true);
  });
  it("is not due when the export is newer than the last save", () => {
    expect(backupDue(daysAgo(1), daysAgo(2), NOW)).toBe(false);
  });
  it("is not due for a recent export even if the account changed since", () => {
    expect(backupDue(daysAgo(10), daysAgo(0), NOW)).toBe(false);
  });
  it("is due when the export is over a month old and the account changed since", () => {
    expect(backupDue(daysAgo(31), daysAgo(0), NOW)).toBe(true);
  });
  it("is not due for an old export the account has not changed since", () => {
    expect(backupDue(daysAgo(31), daysAgo(40), NOW)).toBe(false);
  });
});

describe("backupAgeLabel", () => {
  it("labels the range plainly", () => {
    expect(backupAgeLabel(null, NOW)).toBe("Never");
    expect(backupAgeLabel(daysAgo(0), NOW)).toBe("Today");
    expect(backupAgeLabel(daysAgo(1), NOW)).toBe("Yesterday");
    expect(backupAgeLabel(daysAgo(5), NOW)).toBe("5 days ago");
    expect(backupAgeLabel("not a date", NOW)).toBe("Unknown");
  });
});

function fakeSession(lastExport: string | null): LocalSession {
  return {
    storageInfo: async () => ({ persisted: true, usage: 1_000_000, quota: 10_000_000 }),
    storageUsage: () => ({ bytes: 100_000, otherBytes: 0, limit: 4_000_000 }),
    lastBackupExport: () => lastExport,
    noteBackupExported: () => {},
  } as unknown as LocalSession;
}

// The component reads the real clock, so its fixtures are relative to it
// (the pure-helper tests above use the fixed NOW they pass explicitly).
const realDaysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString();
const readyState = { status: "ready", message: "", workspace: null, savedAt: realDaysAgo(0) } as unknown as LocalState;

describe("SessionHealth backup fact", () => {
  it("shows the last backup and nudges when none exists", () => {
    render(<SessionHealth session={fakeSession(null)} state={readyState} />);
    expect(screen.getByText("Last backup")).toBeTruthy();
    expect(screen.getByText("Never")).toBeTruthy();
    expect(screen.getByText(/No backup has been exported/)).toBeTruthy();
  });
  it("shows a recent backup without the nudge", () => {
    render(<SessionHealth session={fakeSession(realDaysAgo(2))} state={readyState} />);
    expect(screen.getByText("2 days ago")).toBeTruthy();
    expect(screen.queryByText(/No backup has been exported/)).toBeNull();
    expect(screen.queryByText(/over a month old/)).toBeNull();
  });
});
