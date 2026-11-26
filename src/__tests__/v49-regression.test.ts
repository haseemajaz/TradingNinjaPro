import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const read = (...parts: string[]) => readFileSync(join(here, ...parts), "utf8");

describe("v49 wiring", () => {
  it("bundle 1: exports are noted and the side-key stays outside the record", () => {
    const dashboard = read("..", "NinjaDashboard.tsx");
    expect(dashboard).toContain("session.noteBackupExported()");
    const session = read("..", "ninja-session.ts");
    expect(session).toContain("tnp-v2-backup-exported:");
    expect(session).toContain("journalEntries:");
  });

  it("bundle 2: the dashboard mounts the journal review as a lazy panel", () => {
    const dashboard = read("..", "NinjaDashboard.tsx");
    expect(dashboard).toContain("loadJournalReview");
    expect(dashboard).toContain('label="Journal review"');
    expect(dashboard).toContain('href="#journal-title"');
    const panel = read("..", "NinjaJournalReview.tsx");
    expect(panel).toContain('id="journal-title"');
  });
});
