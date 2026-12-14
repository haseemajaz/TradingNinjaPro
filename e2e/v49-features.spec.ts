import { test, expect } from '@playwright/test';

/**
 * v50 bundle C: browser-level proof for the v49 features, which until
 * now had unit/component tests only. The journal spec seeds entries
 * through the app's own export → modify → import round trip, which
 * also exercises the backup import path in a real browser.
 */

test('backup export flips the health strip from Never to Today (v49 bundle 1)', async ({ page }) => {
  await page.goto('/?mode=demo');
  await expect(page.getByRole('heading', { name: 'Know your markets.' })).toBeVisible();
  const health = page.locator('.tnp-health');
  await health.scrollIntoViewIfNeeded();
  await expect(health.getByText('Last backup')).toBeVisible();
  await expect(health.getByText('Never', { exact: true })).toBeVisible();
  await expect(page.getByText(/No backup has been exported/)).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Backup', exact: true }).click();
  await download;
  await expect(health.getByText('Today', { exact: true })).toBeVisible();
  await expect(page.getByText(/No backup has been exported/)).toHaveCount(0);
});

test('journal entries imported in a backup appear in the review panel (v49 bundle 2)', async ({ page }) => {
  await page.goto('/?mode=demo');
  await expect(page.getByRole('heading', { name: 'Know your markets.' })).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Backup', exact: true }).click();
  const download = await downloadPromise;
  const bytes = Buffer.concat(await (await download.createReadStream()).toArray());
  const backup = JSON.parse(bytes.toString());
  const accountId = backup.account.account.id;
  backup.journal = [
    { id: 'e2e-j1', accountId, symbolName: 'BTCUSD', side: 'long', setupType: 'EMA cross', emotion: 'calm', rating: 4, pnl: 120, tags: ['trend'], notes: 'Waited for the retest and it paid.', createdAt: '2026-11-20T10:00:00.000Z' },
    { id: 'e2e-j2', accountId, symbolName: 'ETHUSD', side: 'short', setupType: 'Range fade', emotion: 'rushed', rating: 2, pnl: -45, tags: ['mistake'], notes: 'Chased the breakout without confirmation.', createdAt: '2026-11-21T09:00:00.000Z' },
  ];
  const replacement = { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) };
  page.once('dialog', (d) => d.accept());
  await Promise.all([page.waitForEvent('load'), page.getByLabel('Restore local account backup').setInputFiles(replacement)]);
  await expect(page.getByRole('heading', { name: 'Know your markets.' })).toBeVisible();
  const panel = page.locator('section', { has: page.getByRole('heading', { name: 'Trading journal' }) });
  await panel.scrollIntoViewIfNeeded();
  await expect(panel.getByText('Showing 2 of 2 entries.')).toBeVisible({ timeout: 15_000 });
  await expect(panel.getByText(/Waited for the retest/)).toBeVisible();
  await panel.getByLabel(/Search/).fill('chased');
  await expect(panel.getByText('Showing 1 of 2 entries.')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Export text' })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Export CSV' })).toBeVisible();
});
