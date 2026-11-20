import { test, expect } from '@playwright/test';

test('slow backtest can stop waiting without publishing a late result', async ({page}) => {
  await page.addInitScript(() => {
    const original = window.fetch.bind(window);
    const pending: Array<(response: Response) => void> = [];
    Object.assign(window, {researchPending: pending, resolveResearch: (index: number) => {
      const start = Math.floor(Date.now()/3600000)*3600000 - 50 * 3600000;
      const rows = Array.from({length:40}, (_,i) => [start + i*3600000, '100', '101', '99', '100', '1']);
      pending[index]?.(new Response(JSON.stringify(rows), {status:200,headers:{'content-type':'application/json'}}));
    }});
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/klines') && new URL(url).searchParams.get('limit') === '1000' && new URL(url).searchParams.get('interval') === '1h') return new Promise(resolve => pending.push(resolve));
      if (url.includes('binance.vision')) return Promise.reject(new Error('Offline test'));
      return original(input, init);
    };
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Strategy planner',exact:true}).click();
  await page.getByLabel('Plan name',{exact:true}).fill('Slow request test');
  await page.getByRole('button',{name:'Save plan',exact:true}).click();
  await page.getByRole('button',{name:'Dashboard',exact:true}).click();
  const section=page.locator('.tnp-backtest');
  await section.getByLabel('Saved crypto plan').selectOption({label:'Slow request test · BTC/USDT · 1h · long'});
  await page.evaluate(() => { (window as unknown as {researchPending: unknown[]}).researchPending.length = 0; });
  await section.getByRole('button',{name:'Run backtest'}).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as {researchPending: unknown[]}).researchPending.length)).toBe(1);
  await expect(section.getByRole('button',{name:'Stop waiting'})).toBeVisible();
  await expect(section).toContainText('does not cancel the provider request');
  await section.getByRole('button',{name:'Stop waiting'}).click();
  await expect(section).toContainText('its result will be ignored');
  await expect(section.getByRole('button',{name:'Run backtest'})).toBeFocused();
  await section.getByRole('button',{name:'Run backtest'}).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as {researchPending: unknown[]}).researchPending.length)).toBe(2);
  await page.evaluate(() => (window as unknown as {resolveResearch: (index: number)=>void}).resolveResearch(0));
  await expect(section.getByRole('button',{name:'Running…'})).toBeDisabled();
  await expect(section.getByText('SIMULATION RESULTS')).toHaveCount(0);
  await page.evaluate(() => (window as unknown as {resolveResearch: (index: number)=>void}).resolveResearch(1));
  await expect(section.getByText('SIMULATION RESULTS')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
