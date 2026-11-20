# Deploy TradingNinjaPro on 20i

## What this release needs

A standard HTTPS website hosting package capable of serving HTML, JavaScript and CSS. No running Node.js server, database or exchange key is required. Build locally or in CI; do not upload `node_modules` or run a development server on shared hosting.

## Build for your domain

1. Use Node.js 22 (see `.nvmrc`) and run `npm ci` then `npm run build`.
2. Back up the existing website and its `.htaccess` before replacing anything.
3. Security headers: the build ships `htaccess.txt` containing only header rules (no rewrites). Rename it to `.htaccess` in the document root — or, if the site already has an `.htaccess`, **merge** the `<IfModule mod_headers.c>` block into it instead of overwriting. The CSP starts in Report-Only mode — follow the promotion checklist in `docs/security-headers.md` before enforcing it.
4. In the chosen 20i package, open File Manager (or use SFTP).
5. Upload the **contents** of `dist/` to the domain's configured document root (usually `public_html`). Do not upload a containing `dist` folder.
6. Extract files if using the compiled ZIP. Ensure `index.html`, `assets/`, `brand.svg`, and `manifest.json` are together in the document root.
7. Enable SSL/HTTPS, redirect HTTP using the hosting control panel, and clear the CDN/site cache.
8. Open the real domain in a private browser and run the launch checks below.

For a subdirectory such as `/terminal/`, build with `BASE_PATH=/terminal/ npm run build` and upload there. This app does not require SPA rewrite rules because navigation is client state, not nested URL routes. Preserve any existing WordPress rules; use a separate subdomain/package if unsure.

## Launch checks

- Brand, logo and favicon show correctly; no missing JS/CSS requests.
- Live crypto loads historical candles and updates quotes in an allowed region. Never label demo replay as live.
- Disconnect the network: status changes and new paper orders/manual closes fail until fresh quotes return.
- Forex, gold, silver and each stock load after opting into the third-party chart. Verify each symbol, provider, delay and market-session status; unavailable symbols must not be advertised as live.
- Risk calculator, keyboard focus, mobile layout, CSV export and theme toggle work.
- Licence notices and TradingView attribution remain visible.
- Review your privacy/cookie policy, financial disclosures and market-data display permissions for the intended audience. External widgets contact third parties.
- Confirm backups and rollback. Never upload passwords, personal access tokens, `.git`, or private `.env` files.

## Rollback

Keep the previous deployment ZIP. Replace the new static files with that backup and purge the CDN cache. Retain old hashed assets briefly if possible so already-open tabs are less likely to request missing chunks.

## Local account migration

Saved practice accounts, journal, watchlists and plans belong to the browser origin. Export a JSON backup from the dashboard on the preview domain, then restore it in the matching live/demo mode on your 20i domain. Do not upload personal backups to GitHub or the website document root. Account backups exclude chart drawings and theme. Export and restore native crypto drawings separately for each pair; these are shared by both data modes. Close other app tabs before restoring. Native chart templates have a separate export and restore; disable template autosave first. Current native chart settings have a separate export and restore; disable template autosave first. The settings backup covers appearance, overlays, drawing behavior and enabled plugins; indicators, timeframes, TradingView drawings, theme and template linkage are not included.

Use a current HTTPS browser with Web Locks for automatic saving and single-tab account protection. Confirm that a practice position and journal entry survive refresh. Open a second tab and verify that concurrent account writes are blocked.

## GitHub Pages preview

Set Settings → Pages → Source to GitHub Actions. Enable Actions on the fork, then run the **Publish TradingNinjaPro** workflow. It validates types, lint, tests and bundle size before deploying. The workflow also creates a separate root-path 20i website ZIP as a downloadable Actions artifact. A project Pages build uses `/TradingNinjaPro/`; do not upload that subpath build to a root domain without rebuilding.

## Release limitations

This release has no user login, cloud sync or server-side execution. Local persistence is best effort and not tamper-proof. Planner checklists and trade reviews are manual; the separate crypto-only backtester is a simplified historical simulation, not an AI engine or a prediction. The scanner covers six crypto pairs using completed 15-minute, 1-hour, 4-hour or daily candles, with trend, RSI, ATR, MACD and range context; stale snapshots are labeled and gapped histories rejected. Pair details include distance from SMA 20, position in the completed 20-bar range, Bollinger bands and relative volume, and the current freshness indicator is refreshed in-session. Snapshot export records its scan-time status rather than updating offline. Price alerts run only while the app is open and receiving fresh quotes. RSI alerts check completed candles only while the tab is open and visible; they are rate-limited and are not background notifications. The paper engine still uses midpoint fills, 100× leverage and zero commission. Embedded markets remain display-only and may be delayed/unavailable; chart controls do not synchronize changes made inside widgets. Review provider display permissions, privacy and financial disclosures before production publication.

Backtest reports use `TradingNinjaPro.backtest.v4`; they are descriptive USDT closed-trade statistics, not account backups or predictions. Small-sample and stale-history warnings do not certify data quality. The stale flag records run time only.

## Pair-level freshness checks

In live-data practice mode, the selected-pair status must be checked separately from overall stream activity. Test a feed interruption and reconnect: old quotes must not permit new orders or manual closes; a new stream quote for the same pair is required. Watchlist values should disappear or show unavailable when the pair is not fresh. The app can still display REST-derived prices and clickable controls while the gateway rejects an unsafe action. Stops and pending orders require incoming ticks and can fill at a gap. Freshness reflects local receipt time, not provider accuracy. Test actual access, reconnects and regional restrictions on the intended deployment; automated browser tests use simulated data.

## Quote display checks

During a deliberately delayed quote snapshot, deliver a newer stream update for the selected pair and confirm that the late snapshot does not replace it in the display. Check the waiting and fresh badges on desktop and mobile in both themes. While waiting, displayed prices can be REST-only or stale and controls can look clickable even though unsafe paper actions are rejected. Freshness is based on local receipt time, not an exchange timestamp or a guarantee of accuracy. REST-only prices never enable a paper action. The automated race uses simulated data; repeat feed and outage checks on the actual deployment in a permitted region.

## Backtest and mobile watchlist checks

On a phone, confirm watchlist cards retain instrument, market, quote/data-mode status, open and remove actions; test search and the empty state. Backtests validate the complete adapter response, including forming bars, before excluding incomplete bars. Check provider errors and date labels; malformed or future history should stop the test. The bundled demo loader rejects an entire corrupt series before shifting or slicing; upstream provider omissions before data is bundled may still be undetectable. Check both evaluation windows and their boundary labels; the recent-period option is not automatically independent out-of-sample validation. Hand-calculated indicator examples are regression tests, not a certification or prediction.

## Trade-review checks

Run a demo backtest with closes, check the exit-reason breakdown, filter and empty state, then download both JSON and CSV. Filtering must not change the breakdown or the CSV contents. CSV contains trade rows only; JSON holds the run context. Confirm candle-open timestamps and shifted demo-data labels, responsive cards, and that results remain explicitly simulated. These views do not verify execution or data accuracy.

## Execution-diagnostic checks

Run a backtest with closes and inspect the model-sensitivity panel in both themes and on a phone. Counts may overlap. Both levels touched always resolves to the stop under the current model, even if the open is beyond the target. Open beyond stop includes entry-bar slippage cases and is not solely a market-gap count. Verify the JSON v4 aggregate counts against the trade flags; the CSV adds two boolean columns and always includes every trade. Older consumers of the v3 JSON or prior CSV column set may need updates. These diagnostics do not validate results or change execution assumptions.

## Technical snapshot v3 and phone focus checks

Scan in demo mode, select a pair and check close-versus-SMA and range-position cards on desktop and mobile, in both themes. The 20-bar range includes the latest completed bar and position is unavailable when its width is zero. Change timeframe without scanning and confirm the previous-scan warning. Check the 20-bar return and log-volatility cards: both use 21 completed closes, and volatility is per bar, not annualized. The `TradingNinjaPro.technical-snapshot.v4` JSON includes history sensitivity and `return20Percent` and `logReturnVolatility20Percent` as well as earlier fields; older export consumers must adapt. On phones, enter Focus view and confirm Exit focus restores navigation and header tools without resetting the current workspace. Exports include all pairs and scan-time staleness, not a continuously updating signal or account backup.

## Simulated P&L path checks

Run a backtest with at least one close in demo mode. Confirm the close-indexed step chart starts at zero, the last value matches net P&L, and the expandable cumulative table has one initial row plus one row per close. Check desktop and mobile, including both themes. A backtest with no closes has no path. The graph includes forced end-of-data closes and is not a time chart, account equity, or intratrade drawdown. The underlying v4 JSON report is unchanged and contains trades rather than the derived path.

After running a demo backtest with closes, inspect **Largest realised drawdown**: peak, trough and recovery are close indices, and an unrecovered episode is labeled accordingly. A rising or flat path shows no decline. Compare the depth with the realised drawdown summary, and check the stacked mobile view. Values are simulated and rounded for display; they are not account equity or intratrade risk. The v4 JSON and CSV schemas are unchanged.

With a demo backtest containing closes, check **Beyond the average**: the median, average positive/negative net close and streak counts should match the underlying simulated trade results. Flat closes break streaks; missing categories show a dash. Check the responsive panel in both themes. These are descriptive and include forced end-of-data closes. No panel appears without closes and the v4 JSON/CSV formats are unchanged.

Run a demo backtest with closes and inspect **Entry-to-exit bar span** and the ledger bar-span column. A same-bar close counts as one; both endpoint bars count even if the exit is modeled at an open. Confirm the median and same-bar counts remain unchanged when filtering the ledger. These counts are not elapsed time. Check the panel and ledger in desktop and mobile themes. The JSON v4 and CSV schemas remain unchanged.

Run a demo backtest and select **Compare higher costs**. Verify the original and doubled (5% capped) per-fill assumptions, the side-by-side metrics and the model limitations. Zero remains zero. Changing backtest inputs should clear the old results. The original JSON/CSV exports do not contain the scenario. Download the separate comparison JSON and verify its two trade lists, assumptions, completed candles, source mode and engine label. It is not an account backup or importable file; it includes a plan name and provider data, so handle privately and review sharing rights. Re-running requests data again, which may change the sample. Check mobile and desktop in both themes.

Run a demo backtest and select **Compare periods**. Verify 75%/25% bar counts, UTC dates (shifted in demo), small-sample warnings and the boundary/reset explanations. With the main evaluation window set to recent 25%, check the recent card against the original report; it uses the same original costs. Test mobile and desktop themes, and confirm the review clears when changing inputs. The split is descriptive, not automatically independent out-of-sample, and is not included in existing downloads.
