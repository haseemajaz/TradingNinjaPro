# TradingNinjaPro v0.7.0

> **Versioning note:** 0.7.0 was cut on 11 December 2026, promoting the
> v54–v56 candidates (gate parity and workflow rationalisation, the
> live-demo surfacing, journal insights by rating/instrument/tag and
> the insights export) from `Unreleased` to a named release. 0.6.0 was cut on 10 December 2026, promoting the
> v52 candidate (the journal-insights feature, font subsetting, the
> last colour literals) from `Unreleased` to a named release.
> 0.5.0 was cut on 6 December 2026, promoting the
> v48–v50 candidates (the patch refresh, the backup-export awareness and
> journal-review features, the buy/sell token adoption, the coverage
> floor ratchet and their browser proof) from `Unreleased` to a named
> release. 0.4.0 was cut on 26 November 2026, promoting the
> v44–v46 candidates (IndexedDB persistence, the production smoke suite,
> persistent-storage reporting, the read-only mirror, recovery
> containment, the current dependency floor) from `Unreleased` to a named
> release. 0.3.0 was cut on 22 November 2026, the day the Playwright e2e
> suite first ran green (26/26 locally) — the standing rule adopted in
> v42. The candidate sections below are the road to this release;
> per-release detail also lives in each package's UPDATE and VERIFICATION
> documents. The live demo is published on GitHub Pages after CI succeeds.

## Unreleased

### v76 — The nearly-covered files finished

- Data facade remainder: `replayStart` defaults to speed 1, the `magnetMode` preference validation, and the not-ready-inside-the-lock throws in both chart-preference and template restores, plus the unreadable-prefs refusal.
- Backtest panels: the ledger's singular bar/close wording and its Unavailable span, the order comparison's tiny-value money and its too-small-sample error, the price-alert guards and fired state, the split's tiny early gain and live-mode wording, the sensitivity panel's tiny net P&L, null win rate and unchanged-assumptions note.
- Dependency refresh: @tanstack/react-query 5.108.8 → 5.108.9. TypeScript 7.1.2 still blocked upstream.


### v75 — Data facade and backup parsers tested

- Data facade (`services/api.ts`): storage-absent fallbacks and refusals, corrupt stored drawings, metrics fallbacks and the no-account error, closed-positions page default, zero-quote fallback, journal update spreads.
- Backup parsers (`ninja-chart-preferences-backup.ts`, `ninja-drawing-backup.ts`, `ninja-template-backup.ts`): empty-storage exports, oversized and unreadable stored data, autosave refusal, live-mode lock name, session no longer ready.
- No dependency drift (TypeScript 7.1.2 still blocked upstream).


### v73 — Backtest entry signals finally exercised (18 December 2026)

- @tanstack/react-query 5.108.8, lucide-react 1.94.0 (only drift;
  TypeScript 7 still blocked upstream).
- Every backtest test until now used only ["close-above-sma20"],
  so ema-cross-up, ema-cross-down and close-below-sma20 were
  never evaluated through runBacktest. Tests now pin the cross
  signals (flat bars then a jump — a step at bar 19 does not
  trigger a cross, probed first), the close-below signal, and the
  validation throws. Also pins a valid trade review and the
  completed-RSI length guard, and corrects the v72 duplicate-
  reviews fixture (checked [1] against one rule failed the
  element check itself; now checked [0], pinning the duplicate
  guard alone).


### v72 — Eleven small pure branches pinned (17 December 2026)

- No npm drift this cycle; TypeScript 7 still blocked upstream.
- Eleven reachable branches in mostly-covered pure files, each
  verified at its exact line first: the short-target error message,
  the missing-commission fallback, the flat single-point backtest
  path, the complete alert-trigger sides, the duplicate strategy /
  review / alert guards, the adapter restore no-op, and the split
  report's missing start index. Three candidates were deliberately
  not chased (the backtest-span null side, the journal "—" sides
  and the download type default are unreachable or DOM-only).


### v71 — Dead date helper removed, assertion guards tested (17 December 2026)

- @radix-ui/react-tooltip 1.5.0 (only drift; TypeScript 7 still
  blocked upstream).
- `formatDateFull` removed — a whole-tree search found exactly
  one occurrence, its own definition; no importer, test, e2e or
  doc referenced it. Its sibling `formatDate` (used by four
  components) is now tested, along with the two untested pure
  guards `ensureDefined` / `ensureNotNull` from the chart-plugin
  assertion helpers. The convergence note from v70 otherwise
  stands: the remaining large uncovered areas are whole UI
  components, session wiring and chart-plugin canvas code that
  would need a render/chart harness — a new programme, not a
  bundle.


### v70 — Backup preflight guards completed (16 December 2026)

- postcss-prefix-selector 2.3.0 (only drift; TypeScript 7 still
  blocked upstream).
- The three remaining branches of `preflightBackup` — the guard
  that bounds untrusted backup trees before Zod traverses them —
  are now tested: text over 20,000 chars, the same object
  referenced twice, a self-referential cycle, and a tree over
  500,000 nodes (built without tripping any other guard), plus a
  small-object pass-through. The pure-logic surface is now nearly
  exhausted: the only uncovered pure branches left are the
  unreachable guards recorded in v66–v69, and the remaining large
  uncovered areas are whole UI components and session wiring that
  would need a component-render test harness — a new programme,
  not a bundle.


### v69 — IndexedDB failure paths tested (16 December 2026)

- lucide-react 1.93.0 (only drift; TypeScript 7 still blocked
  upstream).
- The three reachable failure paths of `src/lib/idb-storage.ts`
  that v68 left are now tested: the open error (a database at a
  higher version than the module's fixed version 1, with the
  retry-after-failure reset), the 2,000 ms open timeout (with a
  late success ignored by the settled guard), and the
  version-change close (a higher-version open only succeeds
  because the module's connection closed). Still untested and
  stated as such: `onblocked` and the `onupgradeneeded`
  store-exists side (both unreachable through the module's fixed
  version-1 open) and the `runRead`/`runWrite` request-error and
  transaction-abort handlers (no honest trigger without
  corrupting the database).


### v68 — IndexedDB primary-store path tested (15 December 2026)

- No npm drift this cycle (TypeScript 7 still blocked upstream).
- `fake-indexeddb` added as a devDependency, and the real
  IndexedDB path of `src/lib/idb-storage.ts` — the account's
  primary store, previously covered only by its jsdom
  "unavailable" fallback — now has tests: set/get round-trip,
  missing key, remove, and a stored non-string value
  returning null. The `onerror` / `onblocked` handlers and
  the open timeout are still untested (need a second live
  connection / fake timers) and are stated as such.


### v67 — safe-storage failure-path gaps (15 December 2026)

- vite 8.4.4 (TypeScript 7 still blocked upstream).
- Four tests pin the untested failure-mode guards in
  `src/lib/safe-storage.ts`: the session store round-trip,
  `keys()`, the `getJSON` fallback for a stored `"null"`,
  and set/remove/keys degrading when storage access itself
  is blocked. The `typeof window === "undefined"` guard
  stays untested — unreachable in any browser test run.


### v66 — indicator + id coverage gaps (15 December 2026)

- lucide-react 1.92.0 (TypeScript 7 still blocked upstream).
- Four reachable branches pinned by tests: the MACD
  empty-signal path (MACD line shorter than the signal
  period), the stochastic %D path, VWAP with an undefined
  volume, and the `uid` Math.random fallback. The
  `bytes[6] ?? 0` / `bytes[8] ?? 0` branches in `uid.ts`
  look dead but are required by `noUncheckedIndexedAccess`,
  so they stay.


### v65 — live-P&L coverage gaps (15 December 2026)

- No npm drift this cycle (TypeScript 7 still blocked upstream).
- `src/lib/livePnl.ts`: six reachable branches pinned by tests —
  the snapshot-price fallback to `entryPrice` in `computeLivePnl`
  and `computeLivePrice` when `currentPrice` is undefined, and
  `computePaperMark`, which had no tests at all (no-tick call,
  SHORT call, undefined `contractSize`).
- Coverage branches floor ratchets 31 → 32: the JSON coverage
  run measured true branches at 2367/7378 = 32.0819%, a
  0.08-point margin — thin (six branches of headroom), but a
  real margin, unlike the zero margins that forced three
  withdrawals (v60 precedent).


### v64 — journal dead-branch cleanup (15 December 2026)

- No npm drift this cycle (TypeScript 7 still blocked upstream).
- `src/lib/journal-review.ts`: removed four provably dead branches
  — the CSV quoter's null branch (callers already coalesce to
  `""`) and the three "—" fallbacks in the insights text (the
  values are null exactly when `withPnl` is 0, and the line only
  renders when `withPnl > 0`). Plus a test searching an entry
  whose symbol name is undefined, the one reachable branch the
  coverage run showed untested.
- Coverage branches floor stays at 31: the JSON coverage run
  measured true branches at 32.0005% — a 0.0005-point margin —
  so the scoped ratchet was withdrawn a third time (v60
  precedent) rather than raised on a reading that could dip
  below the floor on the next run.


### v63 — refresh; journal CSV edge coverage (15 December 2026)

- @types/react 19.3.4, typescript-eslint 8.76.0. TypeScript 7
  still blocked upstream (typescript-eslint cap <6.1).
- Journal CSV export tests now pin the RFC 4180 quoter: notes
  with a comma, a quote and a newline, absent optional fields,
  the header-only empty list, and multi-tag joining.
- Coverage branches floor stays at 31: actuals reached exactly
  32.00, a zero margin, so the scoped ratchet was withdrawn
  (v60 precedent) rather than raised on a reading that could
  dip below the floor on the next run.


### v62 — GitHub Actions on Node 24 (14 December 2026)

- All six Node 20 actions in CI and Publish bumped to their current
  Node 24 majors (checkout v7, setup-node v7, configure-pages v6,
  deploy-pages v5, upload-pages-artifact v5, upload-artifact v7),
  clearing the Node 20 deprecation warnings the v61 Publish run
  carried. Deploy only triggers on CI success on main, so checkout
  v7's fork-PR refusal cannot fire.
- No npm drift this cycle (TypeScript 7 still blocked upstream) and
  no coverage ratchet — actuals sit too close to the floors.


### v61 — journal Clear filters; refresh (14 December 2026)

- Journal review gains a Clear filters button: one tap resets the
  search, instrument and period filters; disabled when nothing is set.
- vite 8.4.3. TypeScript 7 still blocked upstream
  (typescript-eslint cap <6.1). No coverage ratchet this cycle —
  actuals sit too close to the floors to ratchet honestly.


### v60 — journal CSV export; refresh; coverage ratchet (14 December 2026)

- Journal review gains a CSV export alongside the text export: one
  row per shown entry (period/search/symbol filters respected), RFC
  4180 quoting, header row, downloaded as TradingNinjaPro-journal.csv.
- Coverage statements floor stays 31: the CSV feature lifted actuals
  to 31.78%, short of the 32% ratchet I scoped — the ratchet is
  withdrawn rather than fudged.
- @fontsource/inter 5.3.2, jsdom 31.3.0, lucide-react 1.91.0.
  TypeScript 7 still blocked upstream (typescript-eslint cap <6.1).


### v59 — journal streaks; coverage ratchet (12 December 2026)

- Journal review shows win/loss streaks (current, longest winning,
  longest losing) over P&L-carrying entries oldest-first, respecting
  the period/search/symbol filters; breakeven breaks a streak and
  P&L-less entries are skipped — the rule is stated in the panel and
  the export, which carries the streak line too.
- Coverage lines floor ratcheted 30 → 31.
- No dependency drift; TypeScript 7 still blocked upstream
  (typescript-eslint cap <6.1).


### v58 — journal time-window filter; refresh; coverage ratchet (12 December 2026)

- Journal review gains a period filter (All time / Last 30 days /
  Last 90 days); entries, all six insight groupings and the export
  follow the window. Entries with unparseable dates are kept, never
  silently hidden.
- Coverage functions floor ratcheted 28 → 29.
- eslint 10.17.0. TypeScript 7 still blocked upstream
  (typescript-eslint cap <6.1).


### v57 — journal insights by side; fresh screenshot; refresh (11 December 2026)

- Journal insights gain a sixth grouping, by side (long vs short),
  with the same P&L-denominator honesty; panel group and export table.
- Fresh 0.7.0 dashboard screenshot (README/docs) and regenerated
  1280×640 social preview; the previous images showed the v0.6 eyebrow.
- postcss 8.5.35 (lockfile). TypeScript 7 still blocked upstream
  (typescript-eslint cap <6.1).


### v56 — Journal insights by tag, coverage ratchet, 0.7.0 cut (A → B → C → D)

- **A:** journal insights group by tag (multi-valued: an entry counts
  once per distinct tag it carries, untagged under "Unspecified"),
  panel group and export table included.
- **B:** coverage branch floor ratcheted 30 → 31.
- **C:** 0.7.0 cut, promoting v54–v56.
- **D:** documentation updated (Word + Google Doc).

## v0.7.0 (11 December 2026)

### v55 — Refresh, journal insights by rating and instrument, insights export, repo finishing (A → B → C → D)

- **A:** jsdom 31.2.0, lucide-react 1.90.0. TypeScript 7 remains
  blocked on typescript-eslint (8.75.0 still caps TS <6.1).
- **B:** journal insights now group by rating (5/5..0/5) and by
  instrument alongside setup and emotion, with the same honest
  P&L-denominator rules; the dashboard panel renders all four groups.
- **C:** the journal text export appends the four insight tables for
  exactly the exported filtered set, so a review can be shared whole.
- **D:** the 1280×640 social-preview image is versioned in `docs/`
  (also uploaded to the repo settings, with the About website field
  pointing at the live demo), and the README links the detailed
  documentation.

### v54 — Refresh, gate parity, workflow rationalisation, live-demo surfacing (A → B → C → D)

- **A:** @playwright/test 1.66.0, jsdom 31.1.0,
  @testing-library/user-event 14.6.15. TypeScript 7 remains blocked on
  typescript-eslint (8.75.0 still caps TS <6.1).
- **B:** the lint script now carries `--max-warnings=0` exactly as CI
  runs it, and a `verify` script mirrors the CI sequence locally
  (audit stays CI-only). Green here means green there.
- **C:** the inherited deploy workflow (job still named "Verify and
  build v0.2", duplicating CI, publishing on every push regardless of
  CI's verdict) now only builds and publishes — Pages site plus the
  root-path website zip — triggered by CI succeeding on main.
- **D:** the GitHub Pages live demo is linked from the README, and
  `docs/security-headers.md` records the honest posture: Pages cannot
  set headers, so the demo runs without CSP/hardening (accepted for a
  simulated-account demo; meta-tag CSP assessed, not adopted).

### v53 — Refresh incl. charts minor, light-theme AA, spec hardening, 0.6.0 cut (A → B → C → D)

- **A:** lightweight-charts 5.3.0 → 5.4.0 (the terminal's core library;
  watched by the full gate), @tanstack/react-query 5.108.7,
  lucide-react 1.89.0, vite 8.4.2. TypeScript 7 remains blocked on
  typescript-eslint (8.75.0 still caps TS <6.1).
- **B:** the light theme's semantic text colours measured under WCAG AA
  on white (buy 3.15, warning 3.50, sell 4.03; white on the light
  primary teal 2.81). Hue-held darkening until every pairing clears
  4.5:1 — tokens light buy `#0a7f51`, sell `#dd132b`, warning
  `#9d6607`, terminal channel mirrors in lockstep, primary/accent teal
  deepened so white button labels clear AA. Dark values untouched. A
  computed-contrast guard pins every pairing.
- **C:** the load-sensitive mobile spec's timeout bump now covers the
  whole file, and its quote mock emits on an interval until the drop —
  the real root cause was a staleness race that burned the whole test
  budget under load.
- **D:** 0.6.0 cut — the journal-insights feature shipped on 0.5.0 in
  v52; the version markers now match the app.

## v0.6.0 (10 December 2026)

### v52 — Refresh, last literals, font subsetting, journal insights (A → B → C → D)

**A — Patch refresh.** Five packages (lockfile): @fontsource/inter and
@fontsource/jetbrains-mono 5.3.1, @radix-ui/react-slot 1.5.3,
@radix-ui/react-tooltip 1.4.4, typescript-eslint 8.75.0. TypeScript 7
remains blocked — 8.75's peer range still caps TypeScript at <6.1,
re-verified.

**B — Last literals.** The tree's only arbitrary hex utility
(BottomPanel's `bg-[#2962ff]`, the TradingView calendar toggle) becomes
the `--tnp-tv` token in both themes; ChartPanel's two `#363a45`
literals become `PALETTE.chip`; the zero-consumer `.tab-active` /
`.tab-inactive` classes are removed. A census guard walks the
component directories so arbitrary hex utilities cannot return
unnoticed.

**C — Font subsetting.** `main.tsx` imports the latin and latin-ext
Fontsource files only: built CSS 166.1 → 127.7 KB raw (40.4 → 19.3 KB
gz), @font-face rules 46 → 14, first load 641.1 → 602.7 KB raw /
166.5 KB gz. Browsers never downloaded the unused subsets' font
files; the win is CSS transfer/parse and dist size.

**D — Journal insights.** The journal review panel gains a read-only
insights strip: per setup type and per emotion — entry count, win
rate and average P&L, computed over the entries carrying a P&L
(P&L-less entries are counted, never silently dropped; missing fields
group under "Unspecified"). Aggregates follow the panel's filtered
view, like the export. No schema change; editing stays in the
terminal.

## v0.5.0 (6 December 2026)

### v51 — Refresh, one palette, WebKit smoke, 0.5.0 cut (A → B → D → C)

**A — Patch refresh.** Ten packages to their current patches (lockfile):
@playwright/test 1.65.2, the radix slot/tooltip patches, react-query
5.108.6, user-event 14.6.14, plugin-react 6.3.1, globals 17.15,
lucide-react 1.88.0, tailwind-merge 3.7.3, vite 8.4.1. TypeScript 7
remains blocked by typescript-eslint's <6.1 cap, re-verified.

**B — One buy/sell palette.** The inherited `--buy`/`--sell` HSL pair
(13 component files) no longer duplicates success/destructive: its four
channel values now equal the canonical palette in both themes (dark
157 87% 43% / 352 91% 62%; light 156 85% 35% / 353 84% 57%), pinned by
a guard that converts the canonical hexes. The zero-consumer `.pnl-*`
legacy classes are removed.

**D — WebKit smoke.** The production suite runs on Chromium and WebKit
(Safari's engine): 6/6, the service-worker offline test included — the
first non-Chromium rendering evidence in the project's history. CI's
browser install gains webkit.

**C — 0.5.0 is cut.** The v48–v50 candidates are promoted to a named
release (see the v0.5.0 heading below); the version markers moved
together — package, shell eyebrow, dashboard eyebrow, production spec.

### v50 — Refresh, token adoption, floor ratchet, v49 browser proof (A → B → D → C)

Dependency refresh (eslint 10.16, lucide 1.82, postcss 8.5.34, vite
8.4.0; TypeScript 7 re-checked and still blocked upstream). The chart
HUD's hard-coded buy/sell hexes now use the theme-variant --tnp-buy /
--tnp-sell tokens — the literals froze the dark theme's values in both
themes. Coverage floors ratcheted to 31/30/28/30. The v49 features
gained browser-level specs (health-strip export flip; journal round
trip through backup export/import), and recording a backup export now
refreshes the health strip immediately.

### v49 — Backup-export awareness + journal review (feature study, 1 → 2)

**1 — Backup-export awareness.** Backup exports are now recorded (a
per-mode timestamp in a localStorage side-key, outside the account
record — no format change). The session health strip gains a "Last
backup" fact, and the account panel nudges when no backup exists or
the last one is over a month old with the account changed since.

**2 — Journal review.** The dashboard gains a read-only journal panel:
full-text search, instrument filter, and a plain-text export of the
filtered view, fed by a read-only session accessor. Editing stays in
the terminal.

### v48 — Patch refresh

@types/react 19.3.3 and vitest / @vitest/coverage-v8 5.1.2 (lockfile;
test-side and types only). The tree's only remaining outdated package
is TypeScript 7.0.2, still blocked by typescript-eslint's <6.1 cap.

## v0.4.0 (26 November 2026)

### v47 — 0.4.0 cut, legend fix, health readout (A + B + D; C already existed)

**A — 0.4.0 is cut.** The v44–v46 candidates are promoted to a named
release (see the v0.4.0 heading below); the version markers moved
together — package, shell eyebrow, dashboard eyebrow, production spec.

**B — Terminal legend fix.** The chart legend header now indents past
the drawing tool rail, which occluded its first ~30 px (the symbol and
the open value) at every width and visibly clipped the OHLC row on
mobile.

**C — Not built: already shipped.** The proposed equity curve exists —
the performance panel's reconstructed-balance chart, with scale labels,
an accessible summary and exact values in its table. Recorded in the
v47 audit as a correction.

**D — Session health readout.** The Local account panel gains a compact
strip — ownership, persistence, record size, last saved — assembled
from the session's existing surfaces.

### v46 — All of the v46 audit, in sequence (A → B → C)

**A — Recovery containment.** The recovery screen's lazy components
(backup controls, read-only mirror) and the error fallback's own backup
controls now sit inside a small dependency-free boundary with a static
fallback, so a chunk failure there degrades locally instead of relying
solely on the global reload-once interceptor — whose loop guard leaves
a second failure, plausibly on the recovery screen itself, unhandled.

**B — Refresh the floor.** Patch/minor bumps (react-query 5.108.4,
lucide-react 1.80, typescript-eslint 8.74, React types) and the
test-stack majors evaluated and adopted: jsdom 31 and jest-dom 8, with
the full suite green untouched. The heavy backtest/scanner component
tests carry explicit 30 s timeouts — they were timing out at the 5 s
default under parallel load, in rotating pairs, while passing
standalone.

**C — Honest numbers.** The production suite now tripwires total boot
transfer (measured 1,117 KB; ceiling 1.6 MB). The dashboard's storage
gauge reports the account record's size from the session's own
restore/save path instead of re-reading the localStorage mirror. The
service worker cache version is bumped (tnp-shell-v3) with the
scope-change discipline recorded in both the worker and the manifest
plugin.

### v45 — All of the v45 audit, in sequence (A → B → C → D)

**A — Durable home.** The session now asks the browser to treat this
origin's storage as persistent once it owns the account, and the
dashboard's Local account panel reports the browser's answer plus the
origin's storage usage — browsers may clear non-persistent site data
after a period away, and that risk is now visible instead of silent.
Docs describe the IndexedDB storage model and the production smoke
suite.

**B — Guard the gates.** The session's two safety gates have browser
tests: a second tab gets the busy state and takes over once the owner
tab closes, and a corrupt stored record blocks boot with the recovery
state instead of being silently replaced.

**C — Precache diet.** The service worker precache is scoped to the
shell + dashboard path (1,214 KB → 704 KB); the terminal, planner and
other views runtime-cache on first open. `check:size` reports the
precache total alongside the first-load budget.

**D — Read-only mirror.** A second tab is no longer a dead end: it can
view a read-only copy of the account (balance, positions, plans,
counts, as-saved time, refresh) read straight from storage — no lock,
no writes, and a corrupt record is never dressed up as an account.

### v44 — All of the v44 audit, in sequence (A → B → C → D)

**A — Ship-shape shell.** The service worker now precaches the app's
entry and view chunks at install from a build-emitted manifest
(`dist/precache.json`, vite plugin; the per-symbol demo data bundles are
excluded by their SYMBOL_TIMEFRAME naming and still runtime-cache). On a
first visit the chunks used to race ahead of the worker's activation and
were never cached, so an offline reload rendered a blank page; asset
lookups also ignore `Vary` (the servers answer `Vary: Origin`, and
install-time fetches carry different Origin headers than page module
requests), and the activate trim now protects the precache list instead
of evicting it oldest-first. Cache version bumped to `tnp-shell-v2`. A
production smoke suite (`test:e2e:prod`, `vite preview`) covers the
built artifact — service worker, offline first visit, release strings —
and runs in CI after the dev suite. The dev e2e config gains a CI
diagnostics profile (retries + trace on first retry, CI only), and
pair-freshness emits until fresh like its sibling specs.

**B — Panel resilience.** The dashboard's lazy panels (performance
review, backtest) render through `LazyPanel` + `PanelBoundary`: a chunk
that fails to load degrades that panel with an in-place retry — a fresh
`lazy()` per attempt, since React.lazy caches a rejected import —
instead of escalating to the shell boundary and replacing the whole
dashboard.

**C — Persistence (Bundle D).** IndexedDB is now the account's primary
store (`src/lib/idb-storage.ts`: a never-throwing, feature-detected
wrapper with a hung-open timeout). Boot reconciles the IDB record with
the localStorage mirror by savedAt (`chooseStoredRecord`); a
localStorage-only record migrates into IDB; a corrupt-but-newest record
still blocks boot rather than being silently replaced. Saves dual-write
and count as durable when either store accepts them, so an account that
outgrows localStorage's quota keeps saving. Where IndexedDB is
unavailable the behaviour is exactly the pre-v44 localStorage path.

**D — Majors evaluation.** lucide-react 0.575 → **1.77** (no icon
renames needed; first load 84% → 85% of budget). TypeScript 5.9 →
**6.0.3**; TypeScript 7.0.2 was evaluated and deferred with evidence —
it typechecks this tree clean (after removing the `baseUrl` option TS 7
removes; paths resolve from the tsconfig), but typescript-eslint does
not support TS 7.0 yet, so adopting it would break the lint gate. TS 7
follows when typescript-eslint lands support.

## v0.3.0 (22 November 2026)

### v43 — Bundle A "Prove it": the e2e suite runs, and 0.3.0 is cut

The verification debt carried since the v40 audit (F1, P0) is closed on the
local axis: with Chromium approved, the 16-spec Playwright suite ran end to
end for the first time. The first full run passed 17/26; triage found one
real app bug and a suite of spec rot — the specs predated the v35 lazy
views, the v36 execution-cost model and the v41 token conversion. Final
state: **26 passed, 0 failed**, alongside the full unit suite. Still not
run: CI (the repo has no git remote) and `npm audit` (the sandbox registry
answers 403); both remain open after this release.

- **App fix — market data is a session concern, not a terminal concern.**
  The session adapter was only connected when the terminal view mounted
  (its wsClient bridge), so a dashboard-only session received no ticks:
  price alerts could never fire and the header's stream health never
  resolved, despite the alerts panel promising evaluation "on other
  workspace screens". The shell now connects the adapter on mount (both
  adapters' connect is idempotent). There is deliberately no disconnect
  cleanup: the terminal's wsClient owns disconnect on unmount, and a shell
  cleanup disconnect can land after the terminal's (re)connect and strand
  the feed stopped for the rest of the session.
- **Spec repairs, by cause.** (i) *Stream modelling* — specs emitted one
  frame at whichever mock socket was current after boot-time socket churn,
  and a single frame ages past the app's 20 s freshness window mid-test;
  they now emit until the app registers freshness, and paper-correctness
  keeps a 1 s repeating stream (`window.liveQuote`), the way a real
  bookTicker behaves. (ii) *v41 tokens* — the paused-orders assertion keyed
  on `p.text-amber-300`; it now keys on the message text. (iii) *v36 costs*
  — the risk-calculator scenario pins the fee/slippage/leverage inputs its
  arithmetic was written against (the dialog now seeds them from the
  account's v2 model; the cost machinery stays covered by the fee step and
  the ninja-risk unit tests), and the midpoint test expects the net $1.04
  unrealised P&L (the fill slipped 5 bps to 100.55025), not the gross $1.05.
  (iv) *Lazy views* — the RSI offline test waits for the dashboard and
  network idle before going offline; a pending chunk import otherwise
  fails into the shell error boundary, which is that boundary working as
  designed. (v) Four long tests carry explicit 120 s timeouts — the v42 F2
  lesson applied to e2e.
- **Version 0.3.0.** `package.json` and the in-app version strings
  (dashboard eyebrow, market-bar badge, footer) move from 0.2 to 0.3, and
  the thirteen candidate sections below stand as this release's contents.
- Added `src/__tests__/v43-regression.test.ts`, guarding the shell-level
  connect and the 0.3.0 markers.

### Unreleased — v42 candidate (22 November 2026 UTC)

Implements bundles B ("Steady suite") and C ("Release hygiene") from the v42 improvement audit. Bundle A ("Prove it") remains the project's top item and still needs a Chromium approval or a git remote; bundle D (IndexedDB) remains sequenced after it. The audit also corrected the v40 record: the shipped terminal chunk is 301 KB, so v40's split saved −7%, not the −17% measured mid-release — chunk claims are now taken from final packaged builds only.

- **The suite's flaky test is fixed (F2).** The all-bundles validation test (decode + validate + re-encode of all 48 demo series) ran at ~4.9 s against the 5 s default timeout and timed out in 2 of the 3 full runs before this release. It now carries an explicit 30 s timeout; a sweep found no other test within 20% of its limit. The full coverage run for this release passed first try.
- **First smoke layer over the most-changed UI (F3).** Twelve behaviour tests (`src/__tests__/v42-smoke.test.tsx`) cover what was previously at ~0%: the chart history loader's load-more eligibility (left-edge, loading/exhausted, gap-window probing), the mobile order ticket (BUY/SELL placement, blocked-reason disabling, LIMIT input reveal, positions P&L rendering), the account bar, and the news overlay's impact popup. Overall coverage rose ~0.4 pt; the point is regression protection for the files that change most, not the number.
- **Accessibility residue closed (F6).** The five icon-only buttons that had no accessible name (chart settings close, templates autosave switch, right-panel toggle, drawing settings close, object tree close) now carry `aria-label`s, guarded by the v42 regression test.
- **Service-worker cache bounded (F5).** The asset cache is trimmed on activate to the newest 150 asset responses; hashed-name accumulation across deploys can no longer grow it without bound. Navigation stays network-first; the strategy is otherwise unchanged.
- **Changelog consolidated (F4).** The thirteen stacked "Unreleased" candidate sections are grouped under this single parent heading, with the standing rule recorded at the top of the file: **0.3.0 is cut when the Playwright e2e suite first runs green.** The package version stays 0.2.0 until then, deliberately.
- **Dependencies refreshed within ranges**: react-query 5.108, Radix slot/tooltip, Playwright 1.65, @types/react 19.3, testing-library patches. The refresh exposed a latent bug it is better to know about: `scripts/build-lib-css.mjs` imported **esbuild via transitive hoisting** without declaring it, and the refresh's dedupe removed the hoisted copy, breaking the library CSS build. esbuild is now a declared, pinned devDependency (^0.28.2). First load rose 80% → 84% of budget, traced to the Radix minor bumps (vendor-ui +5.2 KB); still 16 points of headroom. Deliberately untouched, each needing its own evaluation: lucide-react 1.x (icon renames possible across 100+ imports) and TypeScript 7.
- Added `src/__tests__/v42-regression.test.ts` (4 tests). Playwright e2e is still not run (see the versioning rule above). This candidate is not deployed.

### Unreleased — v41 candidate (22 November 2026 UTC)

Implements the visual bundle (F7) from the v40 improvement audit: the last raw-palette pockets join the design-token system.

- **The mobile trading panel's private theme is retired.** It styled itself with a slate + violet scheme (bg-slate-800/900 surfaces, violet-600 selection, raw red/emerald actions) that matched neither the terminal's tokens nor its light theme. It now uses the same tokens as everything else: card/secondary surfaces, border, foreground/muted-foreground text, the teal **accent** for selection and focus, and the **buy/sell** tokens for its BUY/SELL actions (matching the shared Button variants, including the `hover:bg-sell/90` treatment). The account bar, position cards, lot presets and SL/TP inputs follow the same mapping, so the panel now also renders correctly in the light theme.
- **NewsOverlay no longer hand-rolls both themes.** Its popups used `isDark ? "#1e222d…" : "bg-white…"` ternaries with hard-coded TradingView hex; those branches collapse onto single token classes (`bg-card border-border`, `text-foreground`, `text-muted-foreground`), the impact scale maps to sell/warning/muted, the filter checkboxes to `accent-sell`/`accent-warning`/`accent-accent`, and the now-unused `isDark` prop is removed.
- **The replay UI's orange is the warning token** (ReplayHUD badge/controls, ReplayScrubber progress + thumb); its event dots map to sell/buy/accent. Remaining one-off pockets converted the same way: context-menu and template-delete danger items (destructive), the market-closed banner and the order panel's stale-quote box (warning), and the dashboard news-impact colours (sell/warning/success).
- **Guarded:** `src/__tests__/v41-regression.test.ts` fails if any raw Tailwind palette class appears in `src/pages` or `src/components`. One deliberate exception: `text-yellow-400` star icons (watchlist favourites, journal ratings) — star gold is pictorial, not theme. Census after this release: **0** off-token palette classes besides those five star usages, down from 74+ at the v40 audit.
- No behaviour changes: this is class-for-class restyling onto tokens whose dark values sit close to the old palette shades, plus the NewsOverlay prop removal. Playwright e2e is still not re-run (Chromium approval outstanding); token swaps are exactly the kind of change it exists to eyeball, so run `npm run test:e2e` or push before deploying. This candidate is not deployed.

### Unreleased — v40 candidate (21 November 2026 UTC)

Implements bundles B ("Slim data") and C ("Resilience") from the v40 improvement audit. Bundle A ("Prove it" — first CI/e2e run) still needs a Chromium approval or a git remote; bundle D (IndexedDB) remains designed and sequenced after A.

- **Demo data is now columnar.** The 48 bundled candle series shipped as arrays of objects with the keys repeated per candle (4.24 MB of JSON). They now ship as parallel arrays (`{t, o, h, l, c, v}`) via a small codec (`src/services/demo/data-codec.ts`); the loader decodes once and applies the same whole-series validation as before, and the fetch script emits the new format (`scripts/lib-columnar.mjs`). Measured: series payloads **4,237,045 → 2,190,577 chars (−48.3%)**, built data chunks 4.27 MB → 2.24 MB, total dist 6.9 MB → 4.9 MB. The bundle test now round-trips every shipped file (encode(decode(raw)) === raw), pinning the script encoder and the runtime decoder to identical behaviour.
- **Shell views have an error boundary.** The terminal core had one; the dashboard, planner and other shell views did not, so a render error there unmounted the whole app to a blank page. The view tree now renders inside a small dependency-free `ShellErrorBoundary`, keyed by view (switching views resets it), with a recovery fallback in the shell's own style: an explanation that the local account is stored separately and unchanged, a Reload button, and BackupControls so the account can be exported even while a view is broken. A dedicated shell boundary (rather than reusing the terminal's) keeps the terminal UI kit out of the entry chunk — first load stays at 81% of budget; chunk-load errors continue to be handled by `main.tsx`'s reload-once logic. The lazy splits also made the library build emit shared chunk files, so `check:package` now verifies dependency externality across the whole emitted graph instead of only `index.js` (zustand's external import lives in a chunk; the contract — deps external, bundled nowhere — is unchanged).
- **Terminal chunk split.** `ChartSettingsDialog` and the drawing-tools overlay components (context menu, floating toolbar, settings dialog — `DrawingToolsOverlay.tsx`) are `React.lazy` chunks loaded on first interaction instead of with the chart. The terminal chunk drops **324 KB → 268 KB (−17%)**. The drawing manager/renderers stay in the terminal chunk: they are the chart's drawing engine, attached as primitives, not interaction-only UI — the audit's larger estimate assumed they could move too.
- **Storage visibility completed.** `storageUsage()` now also counts the terminal-local stores (per-symbol drawings, chart templates — the `oc_*` localStorage keys, via a new guarded `keys()` on the safe-storage wrapper) and BackupControls shows them as a separate line. Previously they shared the browser quota invisibly, outside both the 4 MB account cap and the headroom display.
- Added `src/__tests__/v40-regression.test.ts` (6 tests). Playwright e2e is still not re-run (Chromium approval outstanding); the lazy-chunk splits and the boundary fallback are the kind of change it exists to check, so run `npm run test:e2e` or push before deploying. This candidate is not deployed.

### Unreleased — v39 candidate (21 November 2026 UTC)

- Platform majors, all of them: **Vite 6 → 8.3** (Rolldown build; `@vitejs/plugin-react` 4 → 6; first load improved to 77–81% of budget), **Tailwind CSS 3 → 4.3**, **ESLint 9 → 10**, **Vitest 4 → 5**. TypeScript stays on 5.9, as previously decided.
- Tailwind v4 was migrated **by hand** — the official `@tailwindcss/upgrade` tool aborts on this project ("Cannot apply unknown utility class `border-border`": it evaluates `global.css`'s `@apply` rules before the JS-config theme exists). The v3 config is now CSS: `@theme inline` in `global.css` maps every colour/radius/font/animation token onto the existing CSS variables, `dark` keeps its class strategy via `@custom-variant`, keyframes moved into the stylesheet, and content sources are pinned to the v3 set (`@source` + `source(none)`) so the library CSS doesn't grow by scanning examples/tests. Utility renames applied: `shadow-sm`→`shadow-xs`, bare `shadow`→`shadow-sm`, `blur-sm`→`blur-xs`, `outline-none`→`outline-hidden` (preserving the v3 transparent-outline semantics); a base rule restores the theme colour as the default border colour (v4's default is `currentColor`). The PostCSS pipeline now uses `@tailwindcss/postcss` (autoprefixer dropped — v4 prefixes itself); the `.opencharts` scoping is unchanged and the library build still verifies fully scoped. Library CSS grows 52.7 → 77.6 KB raw (v4 emits `@property` registrations and theme variables) but only ~12 KB gzip.
- Dashboard is **event-driven**: the 1.5 s interval that deep-cloned the entire account snapshot (`exportPaperSnapshot` — fills and closed history included, ~40 clones a minute, even when idle) is replaced by a subscription to the demo bus channels the engine already publishes on (`demo:account` incl. equity updates, `demo:positions`, `demo:orders`). Refreshes are coalesced to at most one clone per 1.5 s during event bursts, with a 30 s safety poll and an immediate refresh when the tab becomes visible again.
- Persistence headroom is now visible: `LocalSession.storageUsage()` reports the saved backup's size against the 4 MB cap, and BackupControls shows it (with a warning past 75%) so the ceiling is seen long before a save fails. The IndexedDB migration was **not** done: see V39-UPDATE.md for the reasoning and the recommended design. The session's validate-on-every-flush was also deliberately kept — equity genuinely changes on most ticks, so a change-detection skip would almost never fire, and the parse is the only guard against persisting a corrupt account.
- Added `src/__tests__/v39-regression.test.ts` (4 tests). Playwright e2e is still not re-run (Chromium approval outstanding) — v39's Tailwind migration is the most visual change since v35 and the e2e suite (incl. visual/responsive specs) should be run before deploying. This candidate is not deployed.

### Unreleased — v38 candidate (21 November 2026 UTC)

- Chart Core: toggling dark/light no longer destroys and recreates the chart. The create effect now depends only on symbol and price precision; theme colours (layout, grid, crosshair, scale borders) are applied in place via `applyOptions`, so the visible range, drawings and scroll position survive a theme toggle. (Indicator series still rebuild inside their own hook, as before.)
- `ChartPanel.tsx` decomposed from 2,177 lines to 1,262: history loading → `chart-history.ts`, real-time painting → `chart-realtime.ts`, trade overlays/markers → `chart-overlays.ts`, plugin construction → `chart-plugins-build.ts`, shared types → `chart-panel-types.ts`, HUD components → `ChartPanelHud.tsx`. Moves were verbatim (plus imports/exports); behaviour is unchanged and guarded by the full suite.
- Lightweight Charts upgraded **4.2.3 → 5.3.0**: series are created with `addSeries(CandlestickSeries | LineSeries | HistogramSeries, …)` (17 call sites), replay markers moved to the `createSeriesMarkers` plugin, the watermark moved to the `createTextWatermark` pane plugin (both handles are created/detached with the chart), and the primitive pane-view types were renamed (`IPrimitivePaneView`, `IPrimitivePaneRenderer`, `PrimitivePaneViewZOrder`) across the nine chart-plugin files. The charts bundle grows ~21 KB raw; first load stays at 82% of the 750/220 KB budget.
- Visual bundle: shell breakpoints consolidated from 12 widths to a documented scale — **360 / 480 / 640 / 900 / 1100** (plus 481 as a range lower bound); nearby values were snapped favouring the direction that applies layout tweaks earlier (400/420→480, 540/700→640, 800→900, 1000→1100). The terminal stylesheet gained the shell's accessibility behaviour: a `prefers-reduced-motion` block and a `:focus-visible` ring using the theme's ring colour. Text floor raised to 11px: 99 `text-[10px]` and 22 `text-[9px]` classes across 20+ components and the shell brand caption — worth an eyeball on dense mobile layouts. The order amber `#f0b90b` is now sourced from `PALETTE.order` in indicators, the drawing manager/renderers and the alert action instead of re-typed literals; other drawing/indicator colours are deliberate categorical defaults and were left alone.
- Added `src/__tests__/v38-regression.test.ts` (7 tests) covering the LC5 APIs, the creation-deps invariant, the decomposition, the breakpoint scale, the a11y rules, the text floor and the palette sourcing; `node-test-shims.d.ts` gained the fs surface it needs. Playwright e2e is still not re-run (Chromium approval outstanding); the responsive specs are the safety net for the breakpoint and text-floor changes and should be run before deploying. This candidate is not deployed.

### Unreleased — v37 candidate (21 November 2026 UTC)

- Security headers ship with the build: a Content-Security-Policy in **Report-Only** mode plus enforced `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and `X-Frame-Options`, delivered identically as `public/_headers` (Netlify/Cloudflare-style hosts) and `public/htaccess.txt` (Apache/20i; renamed to `.htaccess` or merged on the server — the build does not copy dotfiles). The policy was derived from the app's actual external surface (Binance REST/WS, TradingView embeds; fonts self-hosted). Rationale and the Report-Only → enforcing promotion checklist live in `docs/security-headers.md`; `DEPLOY_20I.md` gained a merge step. A regression test fails if the two files' policies drift.
- Verification is now gated in CI: a new `npm audit --audit-level=high` step (the audit endpoint is unreachable from local sandboxes, so the gate lives where the network is real) and the test step runs with coverage. Coverage is measured for the first time — **30.5% statements / 29.6% branches / 27.6% functions / 30.0% lines overall; the paper engine is at 93.1 / 83.0 / 96.9 / 95.7** — with ratchet thresholds in `vitest.config.ts` just below those baselines (`@vitest/coverage-v8` added; `npm run test:coverage`). One pre-existing test (adapter composition) gained an explicit 20s timeout: it cold-imports the panel tree and timed out at 5s only under coverage instrumentation; no assertion changed.
- Node aligned on **22** everywhere: `.nvmrc` added, CI moved 20 → 22, deploy already 22, `DEPLOY_20I.md` updated.
- The working tree is now a **git repository** (v36 baseline commit tagged `v36-baseline`, this release tagged `v37`). As before, the release ZIP excludes `.git`; the history lives in the working copy.
- PWA honesty: a minimal service worker (`public/sw.js`) now backs the manifest's install claims — network-first navigations (deploys are never pinned), cache-first for content-hashed assets, cross-origin traffic untouched — registered only in production builds. `theme-color` follows the design tokens per colour scheme (`#0c1119` dark / `#f7f8fa` light, replacing the unmatched `#0a0a0a`), and the manifest colours match the dark token background.
- Added `src/__tests__/v37-regression.test.ts` (7 tests). Playwright e2e is still not re-run — the Chromium download approval timed out again during this release; CI runs the suite on push. This candidate is not deployed.

### Unreleased — v36 candidate (20 November 2026 UTC)

- Added the versioned paper-execution cost model designed in `TradingNinjaPro-v36-Execution-Cost-Design.md`, with the defaults the user approved on 2026-11-20: **10 bps commission and 5 bps adverse slippage per fill, 100× leverage for every asset class, funding reserved but not charged**. Market/limit/stop entry fills and market/take-profit exits slip adversely; stop-loss exits still fill at the triggering tick. Commission is charged to the balance per fill, recorded per closed record (entry share + exit) and per exit fill, and realised P&L is now net of both commissions. Margin uses the model's per-class leverage (100 everywhere, so margins are unchanged).
- Migration is explicit, never silent: v1 snapshots stamp the v1 model (midpoint, zero commission), open positions are never re-priced, and v2 applies only after the new "Upgrade to v2 costs" action on the dashboard. New accounts and account resets start on v2. Snapshots are now format v2 carrying `executionModel`; v1 snapshots and backups still parse and restore.
- The three tools now agree: the order ticket's execution note, the Performance view (new Total commission stat, net realised P&L headline) and the risk calculator (fee/slippage/leverage pre-filled from the account model) all describe the same model. Backtest defaults were already 10/5 bps.
- Added `src/__tests__/v36-regression.test.ts` (11 tests). Also fixed a latent v35 verification gap: the v35 regression test's `node:` imports failed `npm run typecheck` on a clean install (no @types/node); minimal test-only Node declarations now live in `src/types/node-test-shims.d.ts` and typecheck passes with the tests included. This candidate is not deployed.

### Unreleased — v35 candidate (19 November 2026 UTC)

- Split every top-level view into its own chunk: dashboard, planner, risk calculator, embedded market charts and the native terminal (moved to `NinjaNativeTerminal.tsx`) now load on first use via `React.lazy`; the terminal stays mounted after its first visit so chart state survives view switches. The dashboard's backtest suite and performance review are lazy chunks below the fold. Vendor code is split into `vendor-charts`, `vendor-query` and `vendor-ui` chunks. First-load payload fell from 1,203.5 KB raw / 341.6 KB gzip to 614.2 KB / 180.0 KB, and the bundle budget was tightened from 1,250/380 KB to 750/220 KB to lock the gain in.
- Unified the design system: new `src/styles/tokens.css` is the single token source. The hosted shell's colours are now aliases of the shared tokens (terminal teal accent replaces the shell's separate blue; buy/sell match the terminal), chart colours in code come from `src/lib/palette.ts`, and Inter / JetBrains Mono are actually loaded (self-hosted via Fontsource) instead of only being named. Terminal muted-text contrast was raised in both themes (dark 48% → 63% lightness, light 47% → 38%). No layout or behaviour changes.
- Added `src/__tests__/v35-regression.test.ts` (7 tests) guarding the palette/token consistency and the lazy-loading structure. This candidate is not deployed.

### Unreleased — v34 candidate (18 November 2026 UTC)

- Reject immediately marketable paper limits whose protection is crossed at the actual midpoint, before creating an order.
- Block drawing edits until a symbol load completes and wait for preceding local writes. Serialize journal mutations and reject invalid stored journal lists.
- Add mobile position modification, confirmed full/partial closes, per-position freshness messaging, and access to dashboard in-session alerts.
- Improve editor keyboard handling and field labeling; add focused regression tests. This is not a full visual or accessibility redesign and is not deployed.

### Unreleased — v33 candidate (18 November 2026 UTC)

- Correct the position editor's symbol-specific midpoint, quote freshness, and immediate protection updates.
- Expose mobile one-click state and bypass confirmation only for market orders. Add dialog focus, Escape, and tab handling and fix action-key propagation in tables.
- Serialize drawing mutations by symbol within the current tab, surface storage errors, and avoid overwriting unreadable drawing data.
- Correct partial-close event P&L and use the observed midpoint for paper target-gap exits, including gapped stop entries. The backtest retains different bar-based gap assumptions.
- Added unit and mocked-browser regressions; no live-provider or deployment verification is claimed.

### Unreleased — v32 candidate (18 November 2026 UTC)

- Validate pending order prices after tick rounding; reject invalid changes before any order mutation or events.
- Apply pending-order edits atomically, route stop edits to the correct field, and validate a changed stop against the latest engine market. No-change edits no longer claim an update.
- In the TradingNinjaPro paper application, value positions at midpoint, label market confirmation prices as indicative midpoints, and allow local cancellation when the feed is disconnected. Generic adapter defaults remain unchanged.
- Added engine and mocked-feed browser regression tests. Existing corrupted data is not automatically repaired. This candidate is not deployed or verified against a live provider.

## Previous — v30 handoff (17 November 2026)

- Added a responsive EMA/RSI history-length sensitivity disclosure. Snapshot JSON format is now v4 with a new sensitivity field; the comparison is descriptive, not a signal or convergence test.
- Fixed replay initialization on short histories so future bars remain when available; added numeric, UI, export and boundary regression tests.

## Previous — v29 handoff (16 November 2026)

- Added a bounded local wait for RSI requests, late-result rejection, per-adapter outstanding-request and duplicate-key guards, and cooldown retention across effect restarts.
- Added waiting/failure visibility and a responsive needs-attention overview. Timeouts do not cancel requests; two never-settling requests still stop monitoring progress.

## Previous — v28 handoff (16 November 2026)

- Added an expandable selected-pair underlying-values view and documented unrounded RSI filtering, binary numeric precision and data limitations.
- Avoid displaying small nonzero snapshot values as zero; reject missing candle objects explicitly. Indicator formulas and export format remain unchanged.

## Previous — v27 handoff (16 November 2026)

- Added status counts, filtering, responsive alert cards, and confirmation-based re-arm for one-shot price alerts. Re-arm clears the current trigger and may fire on the next qualifying tick.
- Display stored thresholds and trigger prices without rounding tiny values to zero; preserved triggering semantics and backup schema.

## Previous — v26 handoff (16 November 2026)

- Added optional quantity review against modeled stop-loss budget and entered balance, with explicit financial and floating-point limitations.
- Grouped risk inputs, added responsive quantity cards and a bottom close action; improved extreme-value display and unsupported-result validation.

## Previous — v25 handoff (16 November 2026)

- Tightened RSI check identity, context and offline handling; validate OHLCV before computing, and show slow-provider and stale-reading status.
- Added responsive alert-monitoring overview and regression coverage. Slow-request notices do not cancel requests or provide background delivery.

## Previous — v24 handoff (16 November 2026)

- Added per-pair scanner wait deadlines and partial results, pending-request guard, source-context invalidation, and coverage summaries for analyzed, stale and unavailable pairs.
- Added responsive light/dark coverage presentation and lifecycle regression tests. A timeout does not cancel provider requests; a permanently pending request blocks scans in that adapter's current app session. Existing scan-time export format and indicator calculations are unchanged.

## Previous — v23 handoff (16 November 2026)

- Added a responsive pre-run strategy preview and clear fixed-quantity disclosure.
- Prevent stale backtest requests and results from surviving relevant plan or source changes; add stop-waiting, keyboard focus restoration and lifecycle/browser tests. Stopping does not abort the provider request.

### Unreleased — v22 handoff (16 November 2026)

- Added an opt-in intrabar exit-order sensitivity replay and responsive comparison; original result export formats remain unchanged.
- Reject unrepresentable trade levels; updated compatible development dependencies and regression coverage.

### Unreleased — v21 handoff (16 November 2026)

- Added a separate chronological period-comparison report with both simulation results, boundaries, captured OHLCV and model assumptions.
- Added responsive download controls, privacy disclosures, a local report-consistency checker, and replay, data-minimization and browser tests; original report formats and execution rules are unchanged.

### Unreleased — v20 handoff (16 November 2026)

- Added a descriptive winning-close concentration review and arithmetic removal check, with no change to execution or export schemas.
- Added responsive backtest section links and no-trade handling, plus unit and browser verification.

## Unreleased — 16 November 2026 handoff

- Added an optional-methodology captured-candle context review to backtest results, with responsive light/dark presentation.
- Reject malformed runtime backtest sides and rule names; valid fill semantics and existing report formats are unchanged.
- Added calculation, edge-case and browser checks. See TECHNICAL_REVIEW.md and the handoff verification for limitations and dependency audit findings.

- Added a research dashboard, eight named watchlists and saved multi-chart layouts.
- Added mode-isolated local practice accounts, stable journal identity, schema-validated JSON backup/restore and Web Locks single-writer protection.
- Added a manual strategy checklist planner and bounded crypto technical snapshot scanning.
- Kept forex, gold/silver, equities and dashboard embeds display-only, with provider-dependent data labels.
- Disabled native chart-session replay controls in live mode to avoid mixing historical chart replay and current practice execution.
- Added persistence, invalid-import, mode-isolation and workspace-validation tests; documented local-origin migration to 20i.

---

## Upstream changelog

# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) — while the
major version is `0`, minor releases may contain breaking changes.

## [Unreleased]

## [0.3.0] — 2026-09-21

OpenCharts is now installable: `npm install @dylanpersonguy/opencharts`. This
release makes it embeddable without forking — bring your own backend through an
adapter, put the panels in your own layout, and drop it into a page it will not
disturb.

### Added

- **Published as a package**: `@dylanpersonguy/opencharts`, with separate
  entries for the core (`.`), the bundled demo backend (`/demo`), the adapter
  conformance suite (`/conformance`) and a precompiled stylesheet
  (`/style.css`). ESM with type declarations; React 18.2+ is the only peer
  dependency and every other dependency stays external so hosts dedupe them.
  The name `opencharts` on npm belongs to an unrelated project.
- **`<OpenChartsProvider>` is the complete runtime.** It opens the stream, loads
  instruments and accounts, and supplies the query cache, tooltips, market-data
  bridge, notifications and an error boundary. An adapter that fails to load
  shows its error with a retry button instead of a blank screen.
- **`onNotification()`** streams fills, rejections and warnings so a host can
  route them into its own UI; `showNotifications={false}` turns the built-in
  ones off.

- **The adapter contract** (`src/adapter/`). Implement `OpenChartsAdapter` —
  `marketData` required, `trading` and `storage` optional — pass it to
  `<OpenChartsProvider>`, and the terminal runs against your backend. Nothing
  in the project needs to be forked or patched to integrate it.
- **A conformance suite** (`runAdapterConformance`) covering the parts of the
  contract that fail quietly: bar ordering, second-precision timestamps, the
  exclusive `toMs` paging window, unsubscribe actually unsubscribing, and
  rejections arriving as rejected promises. Trading checks are opt-in because
  they submit orders.
- **Composable panels.** `<Chart />`, `<OrderTicket />`, `<Positions />`,
  `<Orders />`, `<Watchlist />` and `<DepthLadder />` can be mounted
  individually inside `<TerminalProvider>`, so an application can put the chart
  in its own layout instead of taking the whole terminal. `<Terminal />` is the
  default arrangement, and `examples/embedded-chart/` shows a custom one.
- **A live example adapter** for Binance's public API in
  `examples/binance-adapter/`, composed with the paper engine so live prices
  can be traded risk-free. Run it with `VITE_ADAPTER=binance npm run dev`.

### Changed

- `services/api.ts` and `services/ws.ts` are now a thin mapping onto the
  installed adapter rather than being wired directly to the demo backend. The
  demo is expressed through the same public contract a third party implements.
- Session replay is built on `marketData.getCandles`, so it works with any
  adapter instead of requiring one of its own.
- The 740-line trading page no longer owns the terminal's state. Shared state
  moved to `<TerminalProvider>`; the page keeps only layout — panel sizes, tab
  selection, visibility — and its markup is unchanged.
- Drawings, chart templates and journal entries route through the adapter's
  optional `storage` driver, defaulting to `localStorage`. Device-local
  preferences deliberately stay local.

### Fixed

- **Notifications were never displayed.** A toast container was removed in an
  earlier cleanup, so all 77 notification calls — including every order
  rejection and its reason — were dropped silently, and a trader clicking Buy
  on an invalid order saw nothing happen. A new accessible viewport renders
  them: errors are announced assertively and stay longer, and repeated
  identical messages collapse into one.
- **The stylesheet leaked into host pages.** It shipped Tailwind's global
  reset, element styles for inputs and tables, `html, body { overflow: hidden }`
  — which froze scrolling on any page that embedded the terminal — and theme
  variables on `:root` named like shadcn/ui's, which overwrote a shadcn host's
  theme. Every rule is now scoped under `.opencharts` at build time, and the
  library build fails if a selector escapes.
- **The runtime only worked inside this repository.** The query client,
  tooltips, market-data bridge and boot sequence lived in the demo's
  `main.tsx`, so `<OpenChartsProvider><Terminal /></OpenChartsProvider>` in any
  other app crashed or showed frozen prices. They now live in the provider.
- Trading calls rejected with a synchronous throw in places, which skipped
  callers' `.catch()` handlers. Everything returns a rejected promise now.

### Removed

- **Bundled analytics.** PostHog was a leftover from the original platform. Its
  key is baked in at build time, so in a published library it could never
  activate — it was only dead weight in every host's bundle. OpenCharts now
  ships no telemetry.
- Five unused dependencies (`react-router-dom` and four Radix packages), and
  the build tools that were listed as runtime dependencies.

## [0.2.0] — 2026-09-17

The first tagged release. It follows a full audit of the codebase: the
typecheck and lint gates were repaired, the paper-trading engine was rebuilt,
and the features that had been sitting dormant were either finished or removed.

### Added

- **Session replay.** Play back the charted symbol's 1-minute history with
  play / pause / stop, speeds from 0.5× to 10×, and a scrubber to seek. Bars
  are revealed progressively and trades closed during the window appear as
  markers.
- **Trade journal.** Entries persist to `localStorage`, scoped per account and
  filterable by symbol. The tab is no longer hidden.
- **Resting orders.** Limit and stop orders now rest as `PENDING` and trigger
  when a tick crosses them — limits fill at their price or better, stops fill
  at the market that triggered them.
- **Order validation** covering size, price, side, stop placement, protective
  levels and free margin, with the reason surfaced to the trader.
- **Test suite**, from 25 tests to 166: the paper engine, indicators, replay,
  journal, live P&L, storage, ids, the event bus, and the order ticket and
  positions table at the component level.
- **ESLint 9** with a flat config including the React Compiler rule set, wired
  to the existing `lint` script.
- **First-load payload budget** (`npm run check:size`), enforced in CI.
- Contributor scaffolding: CI, a live demo deploy, issue and PR templates,
  `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md` and `NOTICE`.

### Changed

- **Candle data loads lazily** per symbol and timeframe. The first-load payload
  dropped from 4.94 MB to ~700 KB.
- **The `api` facade is typed exactly** against the demo implementation, so
  calling a method it does not provide is a compile error rather than a silent
  `null` at runtime.
- **The tick replay** starts at the most recent close and reverses at each end
  of the series, so the opening price matches the chart instead of jumping.
- **Depth-ladder sizes** are derived deterministically from each price level
  and no longer reshuffle on every render.
- **All Web Storage access** goes through a wrapper that degrades instead of
  throwing in private mode, when site data is blocked, or on quota exhaustion.
- Pinch-zoom is no longer blocked by the viewport meta tag.

### Fixed

- **A limit order filled at whatever price the user typed** — a `BUY LIMIT` at
  $1 opened a position at $1.
- **Partial closes did not release margin**, leaving it reserved for units no
  longer held.
- **Take-profit and stop-loss now fill correctly on a gap**: a take-profit is a
  resting limit and gets its price; a stop-loss becomes a market order and
  takes the tick.
- **Indicators crashed the terminal** on a zero, negative, fractional or
  missing period by indexing off the front of the candle array.
- **RSI reported 100 on a flat series** instead of a neutral 50, and **VWAP
  produced `NaN`** for a zero-volume series.
- **The app threw at module load over plain HTTP**, where `crypto.randomUUID`
  is undefined, and **white-screened on a corrupt stored user record**.
- **A throwing event-bus subscriber froze the whole feed**; the same flaw in
  the toast dispatcher silenced order-rejection messages.
- **Order failures were swallowed** on the chart context menu and mobile panel,
  making a rejected order look identical to a fill.
- **Scroll-back history probing walked backwards forever** past the end of the
  data.
- **Live P&L froze at zero** for a freshly filled position until the next poll.
- The chart's scroll-back pagination passed a time range that the data layer
  silently ignored.
- Tick precision for instruments with sub-0.0001 tick sizes.
- Timezone handling: dates are derived from the local calendar rather than UTC,
  which had put the replay picker on a day with no data.

### Removed

- **Fabricated market analysis.** A "trade signals" panel rendered
  STRONG BUY / STRONG SELL recommendations derived from a hash of the symbol
  name, and a sentiment gauge invented a buy/sell split the same way. Both were
  unmounted but present in the tree; they are gone, along with four other
  unmounted panels.
- **Fake news attribution.** Placeholder headlines were credited to Reuters,
  Bloomberg, FT, CNBC and Nikkei. They now carry a "Sample" source and the tab
  is labelled as sample data.
- **The AI trader**, a stub of a closed-source feature with nothing behind it.
- 72 unused query hooks, 64 MB of unreferenced marketing images, and three
  dependencies nothing imported.

[Unreleased]: https://github.com/dylanpersonguy/OpenCharts/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/dylanpersonguy/OpenCharts/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/dylanpersonguy/OpenCharts/releases/tag/v0.2.0
