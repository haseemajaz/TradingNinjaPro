import { useMemo, useState } from "react";
import { downloadText, type JournalEntry } from "./ninja-workspace.ts";
import { filterJournal, filterJournalWindow, journalExportCsv, journalExportText, journalInsights, journalStreaks, type JournalGroupStat } from "./lib/journal-review.ts";

/**
 * Journal review (v49 bundle 2): the journal was reachable only inside
 * the terminal's dialog — unsearchable, unfilterable, unexportable.
 * This dashboard panel is read-only by design (editing stays in the
 * terminal): full-text search, a symbol filter, and a plain-text export
 * of exactly the filtered view.
 */

const fmtPnl = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function InsightGroup({ title, stats }: { title: string; stats: JournalGroupStat[] }) {
  return <div className="tnp-journal-insight-group">
    <h3>{title}</h3>
    <ul>{stats.map((s) => <li key={s.label}>
      <b>{s.label}</b>
      <span>{s.entries} {s.entries === 1 ? "entry" : "entries"}{s.withPnl > 0 ? ` · Win rate ${s.winRate != null ? `${Math.round(s.winRate * 100)}%` : "—"} · Avg P&L ${s.avgPnl != null ? fmtPnl(s.avgPnl) : "—"}` : " · No P&L recorded"}</span>
    </li>)}</ul>
  </div>;
}

export function NinjaJournalReview({ entries }: { entries: JournalEntry[] }) {
  const [query, setQuery] = useState("");
  const [symbol, setSymbol] = useState("");
  const [windowDays, setWindowDays] = useState(0);
  const [now] = useState(() => Date.now());
  const symbols = useMemo(() => [...new Set(entries.map((e) => e.symbolName).filter((s): s is string => Boolean(s)))].sort(), [entries]);
  const ordered = useMemo(() => [...entries].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)), [entries]);
  const shown = useMemo(() => filterJournalWindow(filterJournal(ordered, query, symbol), windowDays, now), [ordered, query, symbol, windowDays, now]);
  const insights = useMemo(() => journalInsights(shown), [shown]);
  const streaks = useMemo(() => journalStreaks(shown), [shown]);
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
          <label>Period<select value={windowDays} onChange={(e) => setWindowDays(Number(e.target.value))}><option value={0}>All time</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></label>
          <button onClick={() => downloadText("TradingNinjaPro-journal.txt", journalExportText(shown), "text/plain")}>Export text</button>
          <button onClick={() => downloadText("TradingNinjaPro-journal.csv", journalExportCsv(shown), "text/csv")}>Export CSV</button>
          <button disabled={query === "" && symbol === "" && windowDays === 0} onClick={() => { setQuery(""); setSymbol(""); setWindowDays(0); }}>Clear filters</button>
        </div>
        <p role="status">Showing {shown.length} of {entries.length} {entries.length === 1 ? "entry" : "entries"}.</p>
        {shown.length > 0 && streaks.counted > 0 && <p role="status">Streaks (P&amp;L entries only, oldest first; breakeven breaks a streak): current {streaks.current > 0 ? `${streaks.current} wins` : streaks.current < 0 ? `${-streaks.current} losses` : "none"} · longest winning {streaks.longestWin} · longest losing {streaks.longestLoss}.</p>}
        {shown.length > 0 && <div className="tnp-journal-insights" aria-label="Journal insights for the entries shown">
          <InsightGroup title="By setup" stats={insights.bySetup} />
          <InsightGroup title="By emotion" stats={insights.byEmotion} />
          <InsightGroup title="By rating" stats={insights.byRating} />
          <InsightGroup title="By instrument" stats={insights.bySymbol} />
          <InsightGroup title="By tag" stats={insights.byTag} />
          <InsightGroup title="By side" stats={insights.bySide} />
        </div>}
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
