import { test, expect } from '@playwright/test';

test('mobile watchlist cards keep pair details and actions accessible', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/?mode=demo');
  const list = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Your watchlists' }) });
  const table = list.getByLabel('Watchlist instruments');
  const bitcoin = table.locator('tr').filter({ hasText: 'Bitcoin' });
  await expect(bitcoin).toContainText('BTC/USDT'); await expect(bitcoin).toContainText('Market');
  await expect(bitcoin.getByRole('button', { name: 'Open Bitcoin' })).toBeVisible();
  await expect(bitcoin.getByRole('button', { name: 'Remove Bitcoin from watchlist' })).toBeVisible();
  expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await list.getByLabel('Search this list').fill('not-a-real-instrument');
  await expect(list.getByText(/No instruments found/)).toBeVisible();
  await list.getByLabel('Search this list').fill('Bitcoin');
  await bitcoin.getByRole('button', { name: 'Remove Bitcoin from watchlist' }).click();
  await expect(list.getByText(/No instruments found/)).toBeVisible();
  await list.getByLabel('Search this list').fill('');
  await list.getByLabel('Add instrument').selectOption('BTCUSD');
  await list.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(bitcoin.getByRole('button', { name: 'Open Bitcoin' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
