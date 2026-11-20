import { expect, test } from '@playwright/test';

test('a delayed REST snapshot cannot replace a newer selected-pair stream quote', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    type MockWindow = Window & { quoteSocket?: MockSocket; sendQuote?: () => void };
    const w = window as MockWindow;
    class MockSocket {
      onopen: (() => void) | null = null; onclose: (() => void) | null = null;
      onerror: (() => void) | null = null; onmessage: ((event: {data: string}) => void) | null = null;
      constructor() { w.quoteSocket = this; setTimeout(() => this.onopen?.(), 10); }
      close() { this.onclose?.(); }
    }
    Object.defineProperty(window, 'WebSocket', { value: MockSocket });
    w.sendQuote = () => w.quoteSocket?.onmessage?.({ data: JSON.stringify({ data: { s: 'BTCUSDT', b: '200', a: '201' } }) });
  });
  let release!: () => void; let started!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const requested = new Promise<void>((resolve) => { started = resolve; });
  await page.route('https://data-api.binance.vision/api/v3/**', async (route) => {
    if (route.request().url().includes('/klines')) {
      const end = Math.floor(Date.now() / 3600000) * 3600000;
      await route.fulfill({ json: Array.from({ length: 100 }, (_, i) => [end - (99 - i) * 3600000, '100', '102', '99', '101', '12']) });
    } else {
      started(); await pending;
      await route.fulfill({ json: { bidPrice: '100', askPrice: '101' } });
    }
  });
  await page.goto('/');
  await page.getByRole('button', { name: /^Crypto/ }).click();
  await requested;
  await expect(page.getByLabel('Selected pair stream status')).toContainText('Waiting for pair quote');
  await page.evaluate(() => (window as unknown as {sendQuote: () => void}).sendQuote());
  await expect(page.getByLabel('Selected pair stream status')).toContainText('Fresh pair quote');
  await expect(page.getByRole('button', { name: 'BUY 201.00000', exact: true })).toBeVisible();
  release();
  await page.waitForTimeout(500);
  await expect(page.getByRole('button', { name: 'BUY 201.00000', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'SELL 200.00000', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
