# Security headers & Content-Security-Policy

Shipped in v37. Two identical deliveries of the same policy live in `public/`, so they are copied into every production build:

- `public/htaccess.txt` — Apache / 20i (the documented production host). It ships with a `.txt` suffix because the build does not copy dotfiles; on the server, rename it to `.htaccess`, or **merge** its `<IfModule mod_headers.c>` block into an existing `.htaccess` rather than overwriting panel or WordPress rules. It contains no rewrite rules.
- `public/_headers` — hosts that read that format (Netlify, Cloudflare Pages). GitHub Pages ignores both files; the preview there simply runs without these headers.

## What is enforced immediately

These headers are safe to enforce on day one and are **not** report-only:

| Header | Value | Why |
| --- | --- | --- |
| `X-Content-Type-Options` | `nosniff` | Stops MIME-type sniffing of the JS/CSS bundles. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Full URL stays on-site; only the origin leaks cross-site. |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()` | The app uses none of these APIs; deny them to any injected content too. |
| `X-Frame-Options` | `DENY` | Legacy companion to the CSP `frame-ancestors 'none'`: the hosted app is not meant to be framed. (The embeddable *library* is integrated into other pages' own documents — it is not this app in an iframe.) |
| `Strict-Transport-Security` | `max-age=31536000` | Active in `_headers` (those hosts are HTTPS-only). In the `.htaccess` rules it is commented out — uncomment once HTTPS is confirmed on every page, as `DEPLOY_20I.md` requires. |

## The CSP starts as Report-Only — on purpose

`Content-Security-Policy-Report-Only` logs violations to the browser console but blocks nothing. The policy was derived from every external origin the code actually uses (grepped from `src/` for this release):

| Directive | Value | Source of the requirement |
| --- | --- | --- |
| `default-src` | `'self'` | Baseline: same-origin unless a directive below says otherwise. |
| `script-src` | `'self' https://s3.tradingview.com` | Own bundles plus the TradingView widget loader. No `'unsafe-inline'`: the app injects no inline scripts (the TradingView config blob is `application/json`, which is not executed and not governed by `script-src`). |
| `style-src` | `'self' 'unsafe-inline'` | Own stylesheets; `'unsafe-inline'` covers runtime style attributes from Radix/Tailwind and the TradingView widgets. Removing it is a future tightening once widget behaviour is observed under enforcement. |
| `img-src` | `'self' data: blob:` | Own icons plus canvas/data-URL images. |
| `font-src` | `'self'` | Inter / JetBrains Mono are self-hosted via Fontsource since v35 — no font CDN is needed. |
| `connect-src` | `'self' https://api.binance.com https://data-api.binance.vision wss://stream.binance.com wss://data-stream.binance.vision` | The app API is same-origin (`API_BASE = ""`); Binance REST + WebSocket are the live feed. If a deployment sets `VITE_API_URL` to another origin, add that origin here. |
| `frame-src` | `https://www.tradingview.com https://s3.tradingview.com` | The embedded forex/gold/stock charts. |
| `worker-src` | `'self'` | The v37 service worker; no third-party workers. |
| `object-src` / `base-uri` / `form-action` / `manifest-src` / `media-src` | `'none'` / `'self'` | Lock-down defaults; nothing in the app needs more. |
| `frame-ancestors` | `'none'` | The hosted app must not be framed (see `X-Frame-Options` above). If you deliberately embed the hosted demo in another page, change this to list that origin in **both** files and drop `X-Frame-Options`. |

## Promotion checklist (Report-Only → enforcing)

1. Deploy with the Report-Only header and use the real domain for at least a week of normal use: dashboard, crypto terminal (live feed), each TradingView embed (forex, gold, silver, stocks), risk calculator, backup export/import, theme toggle, mobile layout.
2. Watch the browser console on each flow for `[Report Only]` CSP violations. Any violation means a legitimate origin is missing from the table above — add it to **both** header files (the v37 regression test fails if the two files' policies drift apart), do not silence it by widening a directive to `*`.
3. When a full pass is clean, rename `Content-Security-Policy-Report-Only` to `Content-Security-Policy` in both files and redeploy.
4. Re-run the launch checks in `DEPLOY_20I.md`. In particular, confirm the TradingView embeds still load — they are the most likely enforcement casualty.
5. Keep the policy in version control with the code; a new external integration is not done until its origin is in the table above.

## The GitHub Pages live demo

The public demo at `https://haseemajaz.github.io/TradingNinjaPro/` is
published by `.github/workflows/deploy-demo.yml` after CI succeeds.
GitHub Pages cannot set response headers, so neither header file applies
there and the demo runs without CSP or the hardening headers above. That
is an accepted trade-off for a simulated-account demo with no credentials
and no server state; it is not the production posture. A meta-tag CSP was
assessed and not adopted: it cannot express `frame-ancestors` or
report-only mode, and a half-policy in the document would drift from the
header policy this file governs. For a real deployment, use a
header-capable host (Apache/20i, Netlify, Cloudflare Pages) and follow the
promotion checklist.
