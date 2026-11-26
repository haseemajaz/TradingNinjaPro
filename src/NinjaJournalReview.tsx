import { useMemo, useState } from "react";
import { downloadText, type JournalEntry } from "./ninja-workspace.ts";

/**
 * Journal review (v49 bundle 2): the journal was reachable only inside
 * the terminal's dialog — unsearchable, unfilterable, unexportable.
 * This dashboard panel is read-only by design (editing stays in the
 * terminal): full-text search, a symbol filter, and a plain-text export
 * of exactly the filtered view.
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

export function NinjaJournalReview({ entries }: { entries: JournalEntry[] }) {
  const [query, setQuery] = useState("");
  const [symbol, setSymbol] = useState("");
  const symbols = useMemo(() => [...new Set(entries.map((e) => e.symbolName).filter((s): s is string => Boolean(s)))].sort(), [entries]);
  const ordered = useMemo(() => [...entries].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)), [entries]);
  const shown = useMemo(() => filterJournal(ordered, query, symbol), [ordered, query, symbol]);
  return <section className="tnp-panel" aria-labelledby="journal-title">
    <span className="tnp-eyebrow">REFLECT, IN WRITING</span>
    <h2 id="journal-title">Trading journal</h2>
    <p>Read-only review of the journal you keep in the terminal — search it, filter it, take it with you. Editing stays in the terminal.</p>
    {entries.length === 0
      ? <div className="tnp-empty">No journal entries yet. Entries you write in the terminal appear here.</div>
      : <>
        <div className="tnp-inline-actions">
          <label>Search<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Notes, setup, emotion, tags…" /></label>
          <label>Instrument<select value={symbol} onChange={(e) => setSymbol(e.target.value)}><option value="">All instruments</option>{symbols.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          <button onClick={() => downloadText("TradingNinjaPro-journal.txt", journalExportText(shown), "text/plain")}>Export {shown.length} {shown.length === 1 ? "entry" : "entries"}</button>
        </div>
        <p role="status">Showing {shown.length} of {entries.length} {entries.length === 1 ? "entry" : "entries"}.</p>
        {shown.length === 0
          ? <div className="tnp-empty">No entries match this search.</div>
          : <div className="tnp-journal-list">{shown.map((e) => <article key={e.id} className="tnp-journal-entry">
            <header><b>{e.symbolName ?? "—"}{e.side ? ` · ${e.side}` : ""}</b><span>{new Date(e.createdAt).toLocaleString()}</span></header>
            {(e.setupType || e.emotion || e.rating != null || e.pnl != null) && <p className="tnp-journal-meta">{[e.setupType, e.emotion ? `Emotion: ${e.emotion}` : null, e.rating != null ? `Rating: ${e.rating}/5` : null, e.pnl != null ? `P&L ${e.pnl}` : null].filter(Boolean).join(" · ")}</p>}
            <p>{e.notes}</p>
            {e.tags.length > 0 && <p className="tnp-journal-tags">{e.tags.map((t) => <span key={t}>{t}</span>)}</p>}
          </article>)}</div>}
      </>}
  </section>;
}
