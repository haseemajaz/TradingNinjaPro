import { test, expect } from '@playwright/test';

test('RSI alerts show offline waiting and checked status without false triggering', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.clock.install();
  await page.goto('/?mode=demo');
  // Views load lazily since v35; wait until the panel exists before cutting the network.
  await expect(page.getByRole('heading', { name: 'Crypto RSI alerts', exact: true })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Crypto RSI alerts', exact: true }) });
  await panel.getByLabel('RSI condition').selectOption('below');
  await panel.getByLabel('RSI threshold').fill('0');
  await panel.getByRole('button', { name: 'Add RSI alert' }).click();
  const overview = panel.getByRole('region', { name: 'RSI alert status' });
  await expect(overview.locator('dl > div').nth(0)).toContainText('1');
  await expect(overview.locator('dl > div').nth(2)).toContainText('1');
  await page.clock.fastForward('00:10');
  await expect(panel.getByText('Armed · awaiting check')).toBeVisible();
  await context.setOffline(false);
  await page.clock.fastForward('00:05');
  await expect(panel.getByText(/Armed · last checked/)).toBeVisible();
  await expect(overview.locator('dl > div').nth(2)).toContainText('0');
  await expect(overview.locator('dl > div').nth(3)).toContainText('0');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('RSI monitor bounds stuck requests and reports waiting groups', async ({ page }) => {
  await page.clock.install();
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    const original = window.fetch.bind(window);
    (window as unknown as { testRsiCalls: string[] }).testRsiCalls = [];
    window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/v3/klines')) {
        const symbol = new URL(url).searchParams.get('symbol') || '';
        (window as unknown as { testRsiCalls: string[] }).testRsiCalls.push(symbol);
        if (symbol === 'ETHUSDT' || symbol === 'SOLUSDT') return new Promise<Response>(() => {});
        const current = Math.floor(Date.now() / 3_600_000) * 3_600_000;
        const rows = Array.from({ length: 100 }, (_, i) => [current - (99 - i) * 3_600_000, '100', '102', '99', '101', '1']);
        return Promise.resolve(new Response(JSON.stringify(rows), { status: 200, headers: { 'content-type': 'application/json' } }));
      }
      return original(input, init);
    }) as typeof fetch;
  });
  await page.goto('/');
  const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Crypto RSI alerts', exact: true }) });
  await panel.getByLabel('RSI condition').selectOption('below'); await panel.getByLabel('RSI threshold').fill('0');
  for (const symbol of ['XRPUSD', 'SOLUSD', 'ETHUSD']) { await panel.getByLabel('RSI instrument').selectOption(symbol); await panel.getByRole('button', { name: 'Add RSI alert' }).click(); }
  await page.clock.fastForward('00:05');
  await expect(panel.getByText(/check in progress/)).toBeVisible();
  await page.clock.fastForward('00:15');
  await expect(panel.getByText(/Check timed out after 15 seconds/)).toBeVisible();
  await page.clock.fastForward('00:05');
  await expect(panel.getByText(/previous request for this pair and timeframe is still pending/)).toBeVisible();
  await page.clock.fastForward('00:15');
  await expect(panel.getByText(/Check timed out after 15 seconds/)).toBeVisible();
  await page.clock.fastForward('00:05');
  await expect(panel.getByText(/Waiting for an available request slot/)).toBeVisible();
  await expect(panel.getByRole('region', { name: 'RSI alert status' }).locator('dl > div').last()).toContainText('3');
  await page.clock.fastForward('01:00');
  expect(await page.evaluate(() => (window as unknown as { testRsiCalls: string[] }).testRsiCalls.filter(s => ['ETHUSDT','SOLUSDT','XRPUSDT'].includes(s)))).toEqual(['ETHUSDT', 'SOLUSDT']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
