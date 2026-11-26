import { test, expect } from '@playwright/test';

// Production smoke tests (v44 F2): these run against the built artifact
// served by `vite preview`, not the dev server — the only place the service
// worker, hashed chunks and PROD-only code paths exist.

test('production build boots the dashboard and identifies the release', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=demo');
  await expect(page.getByRole('heading', { name: 'Know your markets.' })).toBeVisible();
  await expect(page.locator('body')).toContainText('V0.4');
  expect(errors).toEqual([]);
});

test('service worker precaches the shell so a first visit survives offline (v44 F1)', async ({ page, context }) => {
  await page.goto('/?mode=demo');
  await expect(page.getByRole('heading', { name: 'Know your markets.' })).toBeVisible();
  // Wait until this worker controls the page.
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    return !!reg?.active && !!navigator.serviceWorker.controller;
  });
  // The precache must already hold entry/view assets — installed by the
  // worker itself, not accumulated from this page's requests.
  const cachedAssets = await page.evaluate(async () => {
    const names = await caches.keys();
    const name = names.find((n) => n.startsWith('tnp-shell'));
    if (!name) return [];
    const cache = await caches.open(name);
    const requests = await cache.keys();
    return requests.map((r) => new URL(r.url).pathname).filter((p) => p.includes('/assets/'));
  });
  expect(cachedAssets.length).toBeGreaterThan(3);
  expect(cachedAssets.some((p) => p.includes('NinjaDashboard'))).toBe(true);
  // First visit, then offline: the shell and the dashboard must render —
  // before the precache this reload rendered an empty body. The generous
  // timeout is the demo feed's boot behaviour, not the shell's: offline,
  // its initial series loads fail serially before the dashboard settles.
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Know your markets.' })).toBeVisible({ timeout: 30_000 });
});

test('boot transfer stays within its tripwire (v46 F3)', async ({ page }) => {
  // Total bytes the page pulls to boot the dashboard: entry assets plus
  // the demo data the shell-level feed fetches for the watchlist (the
  // v43 alert-liveness price). Measured at 1,117 KB in the v46 audit;
  // the ceiling is a tripwire ~43% above that — only a real regression
  // (an eager import, an unscoped prefetch) should ever cross it.
  const requested = new Set<string>();
  const dataSymbols = new Set<string>();
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    requested.add(path);
    const symbol = /\/([A-Z]+)_\d+m-/.exec(path)?.[1];
    if (symbol) dataSymbols.add(symbol);
  });
  await page.goto('/?mode=demo');
  await expect(page.getByRole('heading', { name: 'Know your markets.' })).toBeVisible();
  // Measure the SETTLED boot, defined by the app's own contract: the
  // shell feed fetches the 1m series for all six watchlist symbols at
  // boot (the v43 alert-liveness design), so settled = all six
  // requested. The byte total is then computed from the built files on
  // disk, NOT from response bodies: body() counting proved lossy under
  // load (v49: identical boots counted anywhere from 353 KB to 1.15 MB
  // across runs — dropped bodies, not missing requests). The request
  // set is the regression surface this tripwire guards (an eager import
  // changes which files load); the disk sizes are exact for the
  // artifact the preview server serves.
  for (let waited = 0; waited < 45_000 && dataSymbols.size < 6; waited += 500) {
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(500); // drain any panel chunk already in flight
  const { statSync } = await import('node:fs');
  let total = 0;
  for (const path of requested) {
    try { total += statSync(`dist${path === '/' ? '/index.html' : path}`).size; } catch { /* not a dist file (e.g. sw registration) */ }
  }
  expect(total).toBeGreaterThan(500_000); // the boot really happened
  expect(total).toBeLessThan(1_600_000);
});
