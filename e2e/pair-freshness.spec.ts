import { test, expect } from '@playwright/test';

test('per-pair status fails closed after disconnect and another pair reconnects', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    type MockWindow = Window & { tnpSocket?: MockSocket; emitTnpQuote?: (pair: string) => void; dropTnpSocket?: () => void };
    const w = window as MockWindow;
    class MockSocket {
      onopen: (() => void) | null = null; onclose: (() => void) | null = null;
      onerror: (() => void) | null = null; onmessage: ((event: { data: string }) => void) | null = null;
      constructor() { w.tnpSocket = this; setTimeout(() => this.onopen?.(), 10); }
      close() { this.onclose?.(); }
    }
    Object.defineProperty(window, 'WebSocket', { value: MockSocket });
    w.emitTnpQuote = (pair) => w.tnpSocket?.onmessage?.({ data: JSON.stringify({ data: { s: pair, b: '100', a: '101' } }) });
    w.dropTnpSocket = () => w.tnpSocket?.close();
  });
  await page.route('https://data-api.binance.vision/api/v3/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/klines')) {
      const end = Math.floor(Date.now() / 3600000) * 3600000;
      await route.fulfill({ json: Array.from({ length: 100 }, (_, i) => [end - (99 - i) * 3600000, '100', '102', '99', '101', '12']) });
    } else await route.fulfill({ json: { bidPrice: '100', askPrice: '101' } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Crypto', exact: true }).click();
  const status = page.getByLabel('Selected pair stream status');
  await expect(status).toContainText('BTC/USDT'); await expect(status).toContainText('Waiting for pair quote');
  // Emit until fresh, like the sibling specs (v43/v44): a single frame can
  // land on a superseded socket during boot-time churn, while a real
  // bookTicker stream repeats.
  await expect(async () => {
    await page.evaluate(() => (window as unknown as { emitTnpQuote: (s: string) => void }).emitTnpQuote('BTCUSDT'));
    await expect(status).toContainText('Fresh pair quote', { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await page.evaluate(() => (window as unknown as { dropTnpSocket: () => void }).dropTnpSocket());
  await expect(status).not.toContainText('Fresh pair quote');
  await page.waitForTimeout(2200);
  await page.evaluate(() => (window as unknown as { emitTnpQuote: (s: string) => void }).emitTnpQuote('ETHUSDT'));
  await expect(status).toContainText('Waiting for pair quote');
  await expect(status).toContainText('New orders and manual closes paused');
  // The reconnect after the drop may still be settling; repeat until fresh.
  await expect(async () => {
    await page.evaluate(() => (window as unknown as { emitTnpQuote: (s: string) => void }).emitTnpQuote('BTCUSDT'));
    await expect(status).toContainText('Fresh pair quote', { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
