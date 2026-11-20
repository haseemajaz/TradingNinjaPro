import { test, expect } from '@playwright/test';

test('mobile technical research navigation and completed-bar results', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=demo');
  await page.getByRole('link', { name: 'Technical snapshot', exact: true }).click();
  const scanner = page.locator('.tnp-scanner'); await expect(scanner.getByRole('heading', { name: 'Crypto technical snapshot' })).toBeVisible();
  await scanner.getByRole('button', { name: 'Scan 6 pairs' }).click(); await expect(scanner.getByText(/Last scan:/)).toBeVisible();
  const coverage = scanner.getByRole('region', { name: 'What this snapshot includes' });
  await expect(coverage).toContainText('Analyzed'); await expect(coverage).toContainText('6 / 6'); await expect(coverage).toContainText('Unavailable');
  const rows = scanner.locator('tbody tr'); await expect(rows).toHaveCount(6);
  await expect(rows.first()).toContainText('completed bars'); await expect(rows.first()).toContainText('ATR 14 / close'); await expect(rows.first()).toContainText('MACD histogram'); await expect(rows.first()).toContainText('20-bar low');
  await expect(scanner.getByText(/historical demo data with shifted dates, not live/)).toBeVisible();
  await scanner.getByRole('link', { name: 'Inspect a pair' }).click();
  const inspector = scanner.locator('.tnp-inspector'); await expect(inspector.getByRole('heading', { name: 'Research detail' })).toBeVisible();
  await scanner.getByRole('link', { name: 'View all pairs' }).click(); await expect(scanner.locator('#snapshot-results')).toBeVisible();
  await expect(inspector.getByText('Close vs SMA 20', { exact: true })).toBeVisible(); await expect(inspector.getByText('Position in 20-bar range', { exact: true })).toBeVisible();
  await expect(inspector.getByText('20-bar return', { exact: true })).toBeVisible(); await expect(inspector.getByText('20-bar log volatility', { exact: true })).toBeVisible();
  await expect(inspector.locator('.tnp-inspector-grid').getByText('Bollinger %B', { exact: true })).toBeVisible(); await expect(inspector.getByText('Relative volume', { exact: true })).toBeVisible();
  await inspector.getByLabel('Inspect pair').selectOption('ETHUSD'); await expect(inspector.getByLabel('Inspect pair')).toHaveValue('ETHUSD');
  await inspector.getByText('Check sensitivity to history length').click();
  const history = inspector.locator('.tnp-history-check');
  await expect(history).toContainText('EMA 50 difference'); await expect(history).toContainText('RSI 14 difference');
  await expect(history).toContainText('not accuracy, convergence or a trading signal');
  await inspector.getByText('View underlying numeric values').click();
  const precision = inspector.locator('.tnp-snapshot-precision');
  await expect(precision.getByText('RSI filters and sorting use', { exact: false })).toBeVisible();
  await expect(precision.locator('dt', { hasText: 'RSI 14' })).toBeVisible();
  await scanner.getByLabel('Timeframe').selectOption('4h'); await expect(inspector.getByText(/previous scan timeframe/)).toBeVisible();
  const download = page.waitForEvent('download'); await scanner.getByRole('button', { name: 'Export all snapshot results (JSON)' }).click();
  const report = JSON.parse(Buffer.concat(await (await (await download).createReadStream()).toArray()).toString());
  expect(report.format).toBe('TradingNinjaPro.technical-snapshot.v4'); expect(report.dataMode).toBe('historical-demo-shifted'); expect(report.results).toHaveLength(6); expect(report.methodology).toContain('not a recommendation'); expect(report.timeframe).toBe('1h'); expect(report.results.find((r: { id: string }) => r.id === 'ETHUSD').analysis).toHaveProperty('bollingerPercentB'); expect(report.results[0].analysis).toHaveProperty('relativeVolume'); expect(report.results[0].analysis).toHaveProperty('priceVsSma20Percent'); expect(report.results[0].analysis).toHaveProperty('rangePositionPercent'); expect(report.results[0].analysis).toHaveProperty('return20Percent'); expect(report.results[0].analysis).toHaveProperty('logReturnVolatility20Percent');
  const eth = report.results.find((r: { id: string }) => r.id === 'ETHUSD').analysis;
  await expect(precision.locator('dt', { hasText: 'RSI 14' }).locator('..').locator('dd')).toHaveText(String(eth.rsi));
  expect(eth.historySensitivity).toHaveProperty('shortBars', 50); expect(eth.historySensitivity).toHaveProperty('emaDifferencePercent'); expect(eth.historySensitivity).toHaveProperty('rsiDifferencePoints');
  const a = report.results[0].analysis;
  expect(a.priceVsSma20Percent).toBeCloseTo((a.close - a.sma20) / a.sma20 * 100, 9);
  expect(a.rangePositionPercent).toBeCloseTo((a.close - a.low20) / (a.high20 - a.low20) * 100, 9);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await scanner.locator('.tnp-table-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(errors).toEqual([]);
});


test('mobile external market displays risk and source context', async ({ page }) => {
  await page.goto('/?mode=demo'); await page.getByRole('button', { name: 'Forex', exact: true }).click();
  await expect(page.getByText('Analysis, not execution.')).toBeVisible();
  await expect(page.getByText('These charts are not connected to the practice account.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Plan a position' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('snapshot freshness ages without changing exported scan-time status', async ({ page }) => {
  await page.clock.install();
  await page.goto('/?mode=demo');
  const scanner = page.locator('.tnp-scanner'); await scanner.getByRole('button', { name: 'Scan 6 pairs' }).click();
  await expect(scanner.getByText(/Last scan:/)).toBeVisible();
  await expect(scanner.locator('tbody tr').first()).toContainText('completed bars');
  await page.clock.fastForward('02:01:00');
  await expect(scanner.locator('tbody tr').first()).toContainText('Stale now');
  await expect(scanner.locator('.tnp-snapshot-coverage').locator('dl > div').nth(1)).toContainText('6');
  await expect(scanner.locator('.tnp-inspector').getByText(/snapshot is stale now/)).toBeVisible();
  const download = page.waitForEvent('download'); await scanner.getByRole('button', { name: 'Export all snapshot results (JSON)' }).click();
  const report = JSON.parse(Buffer.concat(await (await (await download).createReadStream()).toArray()).toString());
  expect(report.results[0].analysis.stale).toBe(false); expect(report.evaluatedAt).toBeTruthy();
  await scanner.getByLabel('Filter').selectOption('low-rsi');
  await expect(scanner.locator('tbody tr')).toHaveCount(6);
  await expect(scanner.locator('.tnp-snapshot-coverage').locator('dl > div').nth(1)).toContainText('6');
});
