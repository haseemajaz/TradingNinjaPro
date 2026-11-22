import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    type MockWindow = Window & { socket?: MockSocket; emitQuote?: (bid: string, ask: string) => void; disconnectQuote?: () => void };
    const w = window as MockWindow;
    class MockSocket {
      onopen: (() => void) | null = null; onclose: (() => void) | null = null;
      onerror: (() => void) | null = null; onmessage: ((event: { data: string }) => void) | null = null;
      constructor() { w.socket = this; setTimeout(() => this.onopen?.(), 10); }
      close() { this.onclose?.(); }
    }
    Object.defineProperty(window, 'WebSocket', { value: MockSocket });
    w.emitQuote = (bid, ask) => w.socket?.onmessage?.({ data: JSON.stringify({ data: { s: 'BTCUSDT', b: bid, a: ask } }) });
    w.disconnectQuote = () => w.socket?.close();
  });
  await page.route('https://data-api.binance.vision/api/v3/**', async route => {
    if (route.request().url().includes('/klines')) {
      const end = Math.floor(Date.now() / 3600000) * 3600000;
      await route.fulfill({ json: Array.from({ length: 100 }, (_, i) => [end - (99 - i) * 3600000, '100', '102', '99', '101', '12']) });
    } else await route.fulfill({ json: { bidPrice: '100', askPrice: '101' } });
  });
  await page.goto('/'); await page.getByRole('button', { name: /^Crypto/ }).click();
  await expect(async () => {
    await page.evaluate(() => (window as unknown as {emitQuote: (b:string,a:string)=>void}).emitQuote('100', '101'));
    await expect(page.getByLabel('Selected pair stream status')).toContainText('Fresh pair quote', { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await page.evaluate(() => {
    const w = window as unknown as { emitQuote: (b: string, a: string) => void; liveQuote?: [string, string] };
    w.liveQuote = ['100', '101'];
    window.setInterval(() => { if (w.liveQuote) w.emitQuote(w.liveQuote[0]!, w.liveQuote[1]!); }, 1_000);
  });
});

test('stop edit applies and a disconnected local cancellation survives reconnection', async ({page}) => {
  const form = page.getByTestId('order-form');
  await form.getByRole('button', { name: 'STOP', exact: true }).click();
  await form.locator('input[type=number]').nth(1).fill('110');
  await form.getByRole('button', { name: /Buy 0.1 BTC\/USDT/ }).click();
  const confirm = page.locator('.max-w-sm').filter({hasText: 'Confirm BUY Order'});
  await expect(confirm).toContainText('Trigger price');
  await confirm.getByRole('button', {name: 'Confirm BUY'}).click();
  await page.getByRole('button', { name: /Orders/ }).first().click();
  const row = page.locator('tr').filter({ hasText: 'STOP' });
  await expect(row).toContainText('110.00000');
  await row.getByRole('button', {name: 'Modify'}).click();
  const edit = page.locator('.max-w-sm').filter({hasText:'Modify BUY STOP'});
  await edit.locator('input[type=number]').first().fill('120');
  await edit.getByRole('button', {name:'Save Changes'}).click();
  await expect(row).toContainText('120.00000');
  await page.evaluate(() => (window as unknown as {disconnectQuote:()=>void}).disconnectQuote());
  await expect(page.getByLabel('Selected pair stream status')).toContainText(/reconnecting|offline/i);
  await row.getByRole('button', {name:'Cancel'}).click();
  await expect(page.getByText('No pending orders')).toBeVisible();
  await page.waitForTimeout(2000);
  await page.evaluate(() => (window as unknown as {emitQuote:(b:string,a:string)=>void}).emitQuote('125','126'));
  await page.getByRole('button', {name:/Positions/}).first().click();
  await expect(page.getByText('No open positions')).toBeVisible();
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('tnp-v2-account:live') || '{}').account?.orders?.[0]?.status)).toBe('CANCELED');
});

test('confirmation and position valuation use the paper midpoint', async ({page}) => {
  const form = page.getByTestId('order-form');
  await form.getByRole('button', { name: /Buy 0.1 BTC\/USDT/ }).click();
  const confirm = page.locator('.max-w-sm').filter({hasText:'Confirm BUY Order'});
  await expect(confirm).toContainText('BTC/USDT');
  await expect(confirm).toContainText('Indicative midpoint');
  await expect(confirm).toContainText('100.50000');
  await expect(confirm).toContainText('can change');
  await confirm.getByRole('button', {name:'Confirm BUY'}).click();
  await expect(page.locator('tr').filter({hasText:'LONG'})).toContainText('100.50000');
  await page.evaluate(() => { const w = window as unknown as { liveQuote?: [string, string] }; w.liveQuote = ['110', '112']; });
  await expect(page.locator('tr').filter({hasText:'LONG'})).toContainText('111.00000');
  // v2 cost model: the fill slipped 5bps to 100.55025, so unrealised P&L is (111 - 100.55025) * 0.1 = $1.04, not the gross $1.05.
  await expect(page.locator('tr').filter({hasText:'LONG'})).toContainText('$1.04');
});

test('sub-tick order is rejected and valid backup remains exportable', async ({page}) => {
  const form = page.getByTestId('order-form');
  await form.getByRole('button', {name:'LIMIT', exact:true}).click();
  await form.locator('input[type=number]').nth(1).fill('0.001');
  await form.getByRole('button', {name:/Buy 0.1 BTC\/USDT/}).click();
  await page.locator('.max-w-sm').filter({hasText:'Confirm BUY Order'}).getByRole('button', {name:'Confirm BUY'}).click();
  await expect(page.getByText(/at least one tick/).first()).toBeVisible();
  await expect(page.getByText(/temporary session/)).toHaveCount(0);
  await page.getByRole('button', {name:/Dashboard/}).first().click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', {name:'Backup', exact:true}).click();
  const text = Buffer.concat(await (await (await download).createReadStream()).toArray()).toString();
  const data = JSON.parse(text); expect(data.account.orders).toHaveLength(0);
});
