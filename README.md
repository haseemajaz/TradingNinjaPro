# TradingNinjaPro

**A self-hosted charting and paper-trading workspace.** Research dashboard,
multi-asset terminal, local practice accounts, journal with insights,
strategy planner, backtester and scanner — in one local-first web app.
No deposits, no brokerage credentials, no real-money execution: every
account is simulated, and your data never leaves your browser.

[![CI](https://github.com/haseemajaz/TradingNinjaPro/actions/workflows/ci.yml/badge.svg)](https://github.com/haseemajaz/TradingNinjaPro/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**▶ [Try the live demo](https://haseemajaz.github.io/TradingNinjaPro/)** — the current build, published automatically after CI passes. Simulated accounts only; your data stays in your browser.

**📖 [Detailed documentation](https://docs.google.com/document/d/1_zuQifOZGdxr8gl-WBaKNqaz6Avof3l8992TMkHzxoI/edit)** — feature guide, architecture, data/storage, execution-cost model, testing, deployment and security headers.

![TradingNinjaPro dashboard](docs/screenshot.png)

Built on [OpenCharts](https://github.com/dylanpersonguy/OpenCharts) and
developed far beyond it: eighteen tagged improvement programmes (v36–v53),
each audit-driven and test-backed, took the fork from a charting demo to a
disciplined practice desk. See [CHANGELOG.md](CHANGELOG.md) for the road.

## Highlights

- **Research dashboard** — up to eight named watchlists, instrument search,
  favourites, session-health strip (storage ownership, persistence, backup
  due-nudges), and direct navigation into market workspaces.
- **Multi-asset terminal** — native crypto charts (Lightweight Charts) with
  drawing tools, indicators, DOM/order ticket and one-/two-/four-chart
  layouts; forex, gold & silver and US stocks via display-only TradingView
  embeds.
- **Paper accounts that behave** — versioned execution-cost model
  (commission, slippage, leverage), limit/stop/pending orders, partial
  closes, position editing, and honest handling of stale or disconnected
  quotes (trading disables rather than fills on dead prices).
- **Durable local persistence** — IndexedDB-primary account store with a
  localStorage mirror, boot reconciliation, cross-tab single-writer locking
  with a read-only mirror for the second tab, persistent-storage requests,
  and a recovery screen instead of silent data loss.
- **Journal with insights** — entries carry setup, emotion, rating, tags
  and P&L; the dashboard reviews them read-only with search, filters,
  plain-text export, and win-rate / average-P&L breakdowns by setup and
  emotion.
- **Planner, backtester, scanner, alerts** — manual strategy checklists
  with risk constraints; a historical backtester with cost comparison and
  period review; a six-pair technical snapshot scanner; price and RSI
  alerts that fire from any view.
- **Validated backup/restore** — versioned JSON backups of account,
  journal, watchlists and plans; invalid or wrong-mode imports are rejected
  before anything is replaced.
- **Offline-capable shell** — service-worker precache of the shell and
  dashboard, installable PWA behaviour, first-load budget enforced in CI
  (currently ~603 KB raw / ~167 KB gzip).
- **Accessibility as a gate** — keyboard paths, labelled controls, mobile
  layouts, reduced-motion support, and a computed WCAG AA contrast guard
  over the design-token palette in both themes.

## Quickstart

Requires Node.js 20.19+, 22.13+, or 24+ (CI uses Node 22).

```sh
npm ci
npm run dev        # development server
npm run build      # production build into dist/
npm run preview    # serve the production build
```

`dist/` is a static website — deploy it to any static host. The package is
marked private to prevent accidental npm publication.

## Data modes

The native crypto terminal uses public Binance market-data endpoints
without an API key. Paper fills use the bid/ask midpoint, not real
exchange matching; the depth ladder is synthetic. Region restrictions and
provider limits apply; do not circumvent them.

`?mode=demo` selects a separate historical replay account, clearly marked
**not live**. Switching modes does not merge accounts.

Forex, precious metals and US stocks use third-party TradingView embeds —
display-only, never a raw-price source for the order engine, scanner or
backtester. Branding and attribution must remain visible; review provider
terms before production use.

## Storage, backups and limits

- Browser-local data is not a login or cloud sync. Clearing site data or
  changing origin loses access to that origin's saves — export a backup
  before moving domains.
- Backups contain private notes and simulated financial history. Keep them
  private; never commit them to a public repository.
- Stops and pending orders do not run while the browser is closed,
  suspended or disconnected. They may trigger at a gap when ticks resume;
  no offline fills are invented.
- Local files are editable and not tamper-proof. Never use this account
  state as proof of trading performance or as a basis for payouts.
- No broker connection, automatic execution, background alerts, cloud sync
  or AI service is included. Nothing here is a trading recommendation.

## Development

```sh
npm run typecheck
npm run lint
npm test                 # unit suite (Vitest)
npm run test:coverage    # coverage with enforced floors
npm run test:e2e         # Playwright, dev server (Chromium)
npm run test:e2e:prod    # Playwright, production build (Chromium + WebKit)
npm run check:size       # first-load budget
```

Current state (v0.6.0): 571 unit tests, 31 dev e2e specs, production smoke
suite on both browser engines, coverage floors ratcheted in
`vitest.config.ts`. CI runs the full gate on every push.

## Licensing

MIT — see [LICENSE](LICENSE). TradingNinjaPro is a fork of
[OpenCharts](https://github.com/dylanpersonguy/OpenCharts); the original
copyright and the [NOTICE](NOTICE) file (including TradingView Lightweight
Charts attribution) remain intact. TradingNinjaPro is not affiliated with
TradingView, Binance, or the products that inspired its workflow direction.
