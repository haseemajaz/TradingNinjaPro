import { test, expect } from '@playwright/test';

test('position editing uses its own fresh midpoint and reflects protection changes immediately', async ({page}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({width:1440,height:900});
  await page.addInitScript(() => {
    type W = Window & {s?: S; emit?: (pair:string,bid:string,ask:string)=>void; drop?:()=>void}; const w=window as W;
    class S {onopen:(()=>void)|null=null; onclose:(()=>void)|null=null; onmessage:((e:{data:string})=>void)|null=null; onerror:(()=>void)|null=null; constructor(){w.s=this;setTimeout(()=>this.onopen?.(),10)} close(){this.onclose?.()}}
    Object.defineProperty(window,'WebSocket',{value:S}); w.emit=(s,b,a)=>w.s?.onmessage?.({data:JSON.stringify({data:{s,b,a}})}); w.drop=()=>w.s?.close();
  });
  await page.route('https://data-api.binance.vision/api/v3/**', route => {
    if(route.request().url().includes('/klines')){const end=Math.floor(Date.now()/3600000)*3600000;return route.fulfill({json:Array.from({length:100},(_,i)=>[end-(99-i)*3600000,'100','102','99','101','12'])});}
    return route.fulfill({json:{bidPrice:'100',askPrice:'101'}});
  });
  const emit = (pair:string,b:string,a:string) => page.evaluate(([pair,b,a]) => (window as unknown as {emit:(p:string,b:string,a:string)=>void}).emit(pair!,b!,a!), [pair,b,a]);
  await page.goto('/'); await page.getByRole('button',{name:/^Crypto/}).click();
  await expect(async () => { await emit('BTCUSDT','100','101'); await emit('ETHUSDT','2000','2001'); await expect(page.getByLabel('Selected pair stream status')).toContainText('Fresh pair quote', { timeout: 1_000 }); }).toPass({ timeout: 15_000 });
  const buy=page.getByTestId('order-form').getByRole('button',{name:/Buy 0.1 BTC\/USDT/}); await buy.click();
  const confirm=page.getByRole('dialog',{name:'Confirm BUY Order'}); await expect(confirm.getByRole('button',{name:'Cancel'})).toBeFocused();
  await page.keyboard.press('Shift+Tab'); await expect(confirm.getByRole('button',{name:'Confirm BUY'})).toBeFocused();
  await page.keyboard.press('Tab'); await expect(confirm.getByRole('button',{name:'Cancel'})).toBeFocused();
  await confirm.getByRole('button',{name:'Confirm BUY'}).click();
  const row=page.locator('tr').filter({hasText:'LONG'}); await expect(row).toContainText('100.50000');
  const modify=row.getByRole('button',{name:'Modify'}); await modify.focus(); await page.keyboard.press('Enter');
  let editor=page.locator('.max-w-md').filter({hasText:'Modify BTCUSD'}); await expect(editor).toBeVisible();
  await expect(editor).toContainText('100.50000'); await editor.locator('input[type=number]').first().fill('120');
  await editor.getByRole('button',{name:'Save Changes'}).click(); await expect(row).toContainText('120.00000');
  await modify.click(); editor=page.locator('.max-w-md').filter({hasText:'Modify BTCUSD'}); await expect(editor.locator('input[type=number]').first()).toHaveValue('120');
  await editor.locator('button').first().click();
  await page.getByRole('button',{name:'BTC/USDT',exact:true}).click(); await page.getByRole('button',{name:/^ETH\/USDT/}).click();
  await expect(page.getByLabel('Selected pair stream status')).toContainText('ETH/USDT'); await modify.click();
  editor=page.locator('.max-w-md').filter({hasText:'Modify BTCUSD'}); await expect(editor).toContainText('100.50000'); await expect(editor).not.toContainText('2,000.');
  await page.evaluate(() => (window as unknown as {drop:()=>void}).drop()); await expect(editor).toContainText('Quote unavailable or stale'); await expect(editor).toContainText('Unavailable');
  await expect(editor.getByRole('button',{name:'Disconnected'})).toBeDisabled();
});

test('confirmation Escape restores focus', async ({page}) => {
  await page.setViewportSize({width:1440,height:900}); await page.goto('/?mode=demo'); await page.getByRole('button',{name:/^Crypto/}).click();
  const buy=page.getByTestId('order-form').getByRole('button',{name:/Buy 0.1 BTC\/USDT/}); await expect(buy).toBeEnabled({timeout:30000}); await buy.focus(); await buy.click();
  const dialog=page.getByRole('dialog',{name:'Confirm BUY Order'}); await expect(dialog).toBeVisible(); await expect(dialog.getByRole('button',{name:'Cancel'})).toBeFocused();
  await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0); await expect(buy).toBeFocused();
});

test('mobile one-click skips only market confirmation', async ({page}) => {
  await page.addInitScript(()=>localStorage.setItem('oneClickTrading','true')); await page.goto('/?mode=demo'); await page.getByRole('button',{name:'Crypto',exact:true}).click();
  await page.waitForTimeout(2000); await page.getByRole('button',{name:'Open trading panel'}).click();
  let panel=page.locator('.fixed.inset-x-0').last(); await expect(panel.getByRole('button',{name:/One-click market orders: on/})).toHaveAttribute('aria-pressed','true');
  await panel.getByRole('button',{name:'STOP',exact:true}).click(); await panel.locator('input[type=number]').first().fill('100000'); await panel.getByRole('button',{name:/^BUY/}).click();
  const dialog=page.getByRole('dialog',{name:'Confirm BUY Order'}); await expect(dialog).toBeVisible(); await dialog.getByRole('button',{name:'Confirm BUY'}).click();
  await page.getByRole('button',{name:'Open trading panel'}).click(); panel=page.locator('.fixed.inset-x-0').last();
  await panel.getByRole('button',{name:/^BUY/}).click(); await expect(page.getByRole('dialog',{name:'Confirm BUY Order'})).toHaveCount(0);
  await expect(page.getByText('Paper order sent')).toBeVisible();
});
