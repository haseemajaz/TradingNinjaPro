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

/** v58: keep entries created within the last `days` (0 = all time).
 *  Unparseable timestamps are kept — hiding an entry over a bad date
 *  would silently shrink the review. */
export function filterJournalWindow(entries: JournalEntry[], days: number, now: number): JournalEntry[] {
  if (!days) return entries;
  const cutoff = now - days * 86_400_000;
  return entries.filter((e) => {
    const t = Date.parse(e.createdAt);
    return Number.isNaN(t) || t >= cutoff;
  });
}

/** v60: CSV export of the shown entries — one row per entry, RFC 4180
 *  quoting (commas/quotes/newlines), empty string for absent fields. */
export function journalExportCsv(entries: JournalEntry[]): string {
  // v64: every value reaching q is already a string or a number —
  // the callers null-coalesce optional fields to "" first — so the
  // old null branch was dead and is gone.
  const q = (v: string | number): string => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["createdAt", "symbolName", "side", "entryPrice", "exitPrice", "pnl", "setupType", "emotion", "rating", "tags", "notes"];
  const rows = entries.map((e) => [
    e.createdAt, e.symbolName ?? "", e.side ?? "", e.entryPrice ?? "", e.exitPrice ?? "", e.pnl ?? "",
    e.setupType ?? "", e.emotion ?? "", e.rating ?? "", e.tags.join("; "), e.notes,
  ].map(q).join(","));
  return [head.join(","), ...rows].join("\n") + "\n";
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
  const head = `TradingNinjaPro journal export — ${entries.length} ${entries.length === 1 ? "entry" : "entries"}\n\n${lines.join("\n\n")}\n`;
  // v55: the insight tables ride along so a review can be shared whole.
  return entries.length > 0 ? `${head}\n${journalInsightsText(entries)}` : head;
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
export interface JournalInsights {
  bySetup: JournalGroupStat[];
  byEmotion: JournalGroupStat[];
  /** v55: "do my 5-star trades actually perform?" — labels "5/5".."0/5", Unspecified last. */
  byRating: JournalGroupStat[];
  /** v55: "which instruments pay me?" */
  bySymbol: JournalGroupStat[];
  /** v56: multi-valued — an entry counts once per tag it carries. */
  byTag: JournalGroupStat[];
  /** v57: long vs short. */
  bySide: JournalGroupStat[];
}

export function journalInsights(entries: JournalEntry[]): JournalInsights {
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
  const groupMulti = (pick: (e: JournalEntry) => string[]): JournalGroupStat[] => {
    const map = new Map<string, { entries: number; withPnl: number; wins: number; total: number }>();
    for (const e of entries) {
      const labels = [...new Set(pick(e).map((t) => t.trim()).filter(Boolean))];
      for (const label of labels.length ? labels : ["Unspecified"]) {
        const g = map.get(label) ?? { entries: 0, withPnl: 0, wins: 0, total: 0 };
        g.entries += 1;
        if (e.pnl != null) {
          g.withPnl += 1;
          g.total += e.pnl;
          if (e.pnl > 0) g.wins += 1;
        }
        map.set(label, g);
      }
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
  const byRating = group((e) => (e.rating != null ? `${e.rating}/5` : null)).sort((a, b) => {
    const rank = (s: JournalGroupStat) => (s.label === "Unspecified" ? -1 : Number.parseInt(s.label, 10));
    return rank(b) - rank(a);
  });
  return {
    bySetup: group((e) => e.setupType),
    byEmotion: group((e) => e.emotion),
    byRating,
    bySymbol: group((e) => e.symbolName),
    byTag: groupMulti((e) => e.tags),
    bySide: group((e) => e.side),
  };
}

/**
 * Insights as plain text (v55): the panel exported the filtered entries
 * but not the insight tables themselves, so a review could not be
 * shared whole. Same filtered set, same honesty rules — groups with no
 * P&L say so instead of inventing a rate.
 */
export interface JournalStreaks {
  /** Signed: positive = current winning run, negative = losing run, 0 = none/breakeven last. */
  current: number;
  longestWin: number;
  longestLoss: number;
  /** P&L-carrying entries the streaks were counted over. */
  counted: number;
}

/** v59: win/loss streaks over P&L-carrying entries, oldest first.
 *  Breakeven (P&L 0) breaks a streak; entries without P&L are skipped. */
export function journalStreaks(entries: JournalEntry[]): JournalStreaks {
  const ordered = entries
    .filter((e) => e.pnl != null)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  let current = 0, longestWin = 0, longestLoss = 0;
  for (const e of ordered) {
    const sign = Math.sign(e.pnl!);
    current = sign === 0 ? 0 : Math.sign(current) === sign ? current + sign : sign;
    longestWin = Math.max(longestWin, current);
    longestLoss = Math.max(longestLoss, -current);
  }
  return { current, longestWin, longestLoss, counted: ordered.length };
}

// v64: winRate/avgPnl/totalPnl are null exactly when withPnl is 0
// (see journalInsights), and this line only renders them when
// withPnl > 0 — so the old "—" fallbacks were dead and are gone.
export function journalInsightsText(entries: JournalEntry[]): string {
  const insights = journalInsights(entries);
  const section = (title: string, stats: JournalGroupStat[]) =>
    `${title}\n${stats.map((s) => `  ${s.label}: ${s.entries} ${s.entries === 1 ? "entry" : "entries"}${s.withPnl > 0 ? ` · Win rate ${Math.round(s.winRate! * 100)}% · Avg P&L ${s.avgPnl!.toFixed(2)} · Total P&L ${s.totalPnl!.toFixed(2)}` : " · No P&L recorded"}`).join("\n")}`;
  const streaks = journalStreaks(entries);
  return [
    "Journal insights (for the entries above)",
    `Streaks (P&L entries only, oldest first; breakeven breaks a streak): current ${streaks.current > 0 ? `${streaks.current} wins` : streaks.current < 0 ? `${-streaks.current} losses` : "none"} · longest winning ${streaks.longestWin} · longest losing ${streaks.longestLoss} · counted over ${streaks.counted} ${streaks.counted === 1 ? "entry" : "entries"}`,
    section("By setup", insights.bySetup),
    section("By emotion", insights.byEmotion),
    section("By rating", insights.byRating),
    section("By instrument", insights.bySymbol),
    section("By tag (an entry counts once per tag it carries)", insights.byTag),
    section("By side", insights.bySide),
  ].join("\n\n") + "\n";
}
