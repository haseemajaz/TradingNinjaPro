import type { JournalEntry } from "../ninja-workspace.ts";

/**
 * Journal review helpers (v49/v52): pure filtering, export and insight
 * aggregation for the dashboard's read-only journal panel. Kept out of
 * the component file so fast refresh (and CI's --max-warnings=0 lint)
 * stays clean.
 */

export function filterJournal(entries: JournalEntry[], query: string, symbol: string): JournalEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter((e) => {
    if (symbol && e.symbolName !== symbol) return false;
    if (!q) return true;
    const haystack = [e.notes, e.setupType ?? "", e.emotion ?? "", e.symbolName ?? "", ...e.tags].join("\n").toLowerCase();
    return haystack.includes(q);
  });
}

export function journalExportText(entries: JournalEntry[]): string {
  const lines = entries.map((e) => {
    const head = [new Date(e.createdAt).toLocaleString(), e.symbolName ?? "—", e.side ?? "", e.setupType ?? ""].filter(Boolean).join(" · ");
    const meta = [
      e.pnl != null ? `P&L ${e.pnl}` : null,
      e.emotion ? `Emotion: ${e.emotion}` : null,
      e.rating != null ? `Rating: ${e.rating}/5` : null,
      e.tags.length ? `Tags: ${e.tags.join(", ")}` : null,
    ].filter(Boolean).join(" · ");
    return [head, meta, e.notes].filter(Boolean).join("\n");
  });
  return `TradingNinjaPro journal export — ${entries.length} ${entries.length === 1 ? "entry" : "entries"}\n\n${lines.join("\n\n")}\n`;
}

export interface JournalGroupStat {
  label: string;
  /** All entries in the group, with or without a recorded P&L. */
  entries: number;
  /** Entries carrying a P&L — the denominator for win rate and averages. */
  withPnl: number;
  wins: number;
  /** wins / withPnl (a breakeven P&L counts in the denominator, not as a win); null when no entry carries a P&L. */
  winRate: number | null;
  avgPnl: number | null;
  totalPnl: number | null;
}

/**
 * Journal insights (v52): the entries have always recorded setup,
 * emotion and P&L, but nothing aggregated them. Groups by setup type
 * and by emotion; entries without the field group under "Unspecified",
 * and entries without a P&L are counted in `entries` but never in the
 * P&L denominators — no silent drops.
 */
export function journalInsights(entries: JournalEntry[]): { bySetup: JournalGroupStat[]; byEmotion: JournalGroupStat[] } {
  const group = (pick: (e: JournalEntry) => string | null | undefined): JournalGroupStat[] => {
    const map = new Map<string, { entries: number; withPnl: number; wins: number; total: number }>();
    for (const e of entries) {
      const label = pick(e)?.trim() || "Unspecified";
      const g = map.get(label) ?? { entries: 0, withPnl: 0, wins: 0, total: 0 };
      g.entries += 1;
      if (e.pnl != null) {
        g.withPnl += 1;
        g.total += e.pnl;
        if (e.pnl > 0) g.wins += 1;
      }
      map.set(label, g);
    }
    return [...map.entries()]
      .map(([label, g]) => ({
        label,
        entries: g.entries,
        withPnl: g.withPnl,
        wins: g.wins,
        winRate: g.withPnl > 0 ? g.wins / g.withPnl : null,
        avgPnl: g.withPnl > 0 ? g.total / g.withPnl : null,
        totalPnl: g.withPnl > 0 ? g.total : null,
      }))
      .sort((a, b) => b.entries - a.entries || a.label.localeCompare(b.label));
  };
  return { bySetup: group((e) => e.setupType), byEmotion: group((e) => e.emotion) };
}
