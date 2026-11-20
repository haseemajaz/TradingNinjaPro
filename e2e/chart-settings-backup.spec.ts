import { test, expect } from '@playwright/test';

test('chart settings restore confirms and preserves other local data', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=demo'); await expect(page.getByRole('heading', { name: 'Know your markets.' })).toBeVisible();
  await page.evaluate(() => { localStorage.setItem('trader_prefs:local-user', JSON.stringify({ showGrid: 'false', chartTemplateAutosave: 'false', accentColor: 'blue' })); localStorage.setItem('oc_drawings_BTCUSD', 'unaffected'); });
  const wait = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export chart settings' }).click();
  const bytes = Buffer.concat(await (await (await wait).createReadStream()).toArray()); const backup = JSON.parse(bytes.toString()); expect(backup.preferences).toEqual({ showGrid: 'false' });
  backup.preferences.showGrid = 'true'; const replacement = { name: 'settings.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) };
  page.once('dialog', (d) => d.dismiss()); await page.getByLabel('Restore native chart settings backup').setInputFiles(replacement);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('trader_prefs:local-user')!).showGrid)).toBe('false');
  await page.evaluate(() => localStorage.setItem('trader_prefs:local-user', JSON.stringify({ showGrid: 'false', chartTemplateAutosave: 'true', accentColor: 'blue' })));
  page.once('dialog', (d) => d.accept()); await page.getByLabel('Restore native chart settings backup').setInputFiles(replacement); await expect(page.getByText(/Disable native chart template autosave before restoring chart preferences/)).toBeVisible();
  await page.evaluate(() => localStorage.setItem('trader_prefs:local-user', JSON.stringify({ showGrid: 'false', chartTemplateAutosave: 'false', accentColor: 'blue' })));
  page.once('dialog', (d) => d.accept()); await Promise.all([page.waitForEvent('load'), page.getByLabel('Restore native chart settings backup').setInputFiles(replacement)]);
  await expect(page.getByRole('heading', { name: 'Native chart settings backups' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('trader_prefs:local-user')!))).toMatchObject({ showGrid: 'true', accentColor: 'blue', chartTemplateAutosave: 'false' });
  expect(await page.evaluate(() => localStorage.getItem('oc_drawings_BTCUSD'))).toBe('unaffected');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); expect(errors).toEqual([]);
});
