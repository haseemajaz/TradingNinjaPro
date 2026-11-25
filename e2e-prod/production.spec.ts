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
  let total = 0;
  let sawData = false;
  const bodies: Promise<void>[] = [];
  page.on('response', (r) => {
    if (/_\d+m-/.test(new URL(r.url()).pathname)) sawData = true;
    bodies.push((async () => { try { total += (await r.body()).length; } catch { /* body gone */ } })());
  });
  await page.goto('/?mode=demo');
  await expect(page.getByRole('heading', { name: 'Know your markets.' })).toBeVisible();
  // Measure the SETTLED boot. The boot is two-phase: shell assets land
  // fast (~400 KB), then the shell feed fetches the watchlist's data
  // chunks after a pause — a fixed window (v46) and a naive stability
  // poll (v48, first attempt) both mistook the pause for completion and
  // counted ~407 KB. Settled means: at least one data chunk has arrived
  // AND the total has been stable for 2s, with a generous cap.
  let last = -1, stableFor = 0;
  for (let waited = 0; waited < 45_000 && !(sawData && stableFor >= 2_000); waited += 500) {
    await page.waitForTimeout(500);
    await Promise.allSettled(bodies);
    if (total === last) stableFor += 500; else { stableFor = 0; last = total; }
  }
  await Promise.allSettled(bodies);
  expect(total).toBeGreaterThan(500_000); // the boot really happened
  expect(total).toBeLessThan(1_600_000);
});
