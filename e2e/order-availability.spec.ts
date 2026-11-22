import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    type MockWindow = Window & { socket?: MockSocket; emitQuote?: (pair: string) => void; disconnectQuote?: () => void };
    const w = window as MockWindow;
    class MockSocket {
      onopen: (() => void) | null = null; onclose: (() => void) | null = null;
      onerror: (() => void) | null = null; onmessage: ((event: { data: string }) => void) | null = null;
      constructor() { w.socket = this; setTimeout(() => this.onopen?.(), 10); }
      close() { this.onclose?.(); }
    }
    Object.defineProperty(window, 'WebSocket', { value: MockSocket });
    w.emitQuote = pair => w.socket?.onmessage?.({ data: JSON.stringify({ data: { s: pair, b: '100', a: '101' } }) });
    w.disconnectQuote = () => w.socket?.close();
  });
  await page.route('https://data-api.binance.vision/api/v3/**', async route => {
    if (route.request().url().includes('/klines')) {
      const end = Math.floor(Date.now() / 3600000) * 3600000;
      await route.fulfill({ json: Array.from({ length: 100 }, (_, i) => [end - (99 - i) * 3600000, '100', '102', '99', '101', '12']) });
    } else await route.fulfill({ json: { bidPrice: '100', askPrice: '101' } });
  });
});

test('desktop order ticket follows selected-pair freshness', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: /^Crypto/ }).click();
  const form = page.getByTestId('order-form');
  await expect(form).toContainText('BTC/USDT');
  await expect(form.getByRole('status')).toContainText('New orders are paused');
  await expect(form.getByRole('button', { name: /Waiting for fresh pair quote|Disconnected — Trading Disabled/ })).toBeDisabled();
  await expect(async () => {
    await page.evaluate(() => (window as unknown as { emitQuote: (s: string) => void }).emitQuote('BTCUSDT'));
    await expect(page.getByLabel('Selected pair stream status')).toContainText('Fresh pair quote', { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await expect(form.getByRole('button', { name: /Buy 0.1 BTC\/USDT/ })).toBeEnabled();
  await page.evaluate(() => (window as unknown as { disconnectQuote: () => void }).disconnectQuote());
  await expect(form.getByRole('button', { name: /Waiting for fresh pair quote|Disconnected — Trading Disabled/ })).toBeDisabled();
  await expect(form.getByRole('status')).toContainText('New orders are paused');
});

test('mobile order buttons follow feed and panel controls are named', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Crypto/ }).click();
  await page.getByRole('button', { name: 'Open trading panel' }).click();
  await expect(page.getByRole('button', { name: 'Close trading panel' })).toBeVisible();
  await expect(page.locator('.fixed.inset-x-0')).toContainText('Balance: $100,000');
  await expect(page.locator('.fixed.inset-x-0').getByText(/New orders are paused until a fresh stream quote arrives/)).toBeVisible();
  await expect(page.locator('.fixed.inset-x-0').getByRole('button', { name: /^BUY/ })).toBeDisabled();
  await expect(page.locator('.fixed.inset-x-0').getByRole('button', { name: /^SELL/ })).toBeDisabled();
  await expect(async () => {
    await page.evaluate(() => (window as unknown as { emitQuote: (s: string) => void }).emitQuote('BTCUSDT'));
    await expect(page.locator('.fixed.inset-x-0').getByRole('button', { name: /^BUY/ })).toBeEnabled({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await page.evaluate(() => (window as unknown as { disconnectQuote: () => void }).disconnectQuote());
  await expect(page.locator('.fixed.inset-x-0').getByRole('button', { name: /^BUY/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Close trading panel' }).click();
  await expect(page.getByRole('button', { name: 'Open trading panel' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
