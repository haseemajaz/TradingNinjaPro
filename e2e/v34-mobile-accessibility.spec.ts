import { test, expect } from '@playwright/test';

// v53: these mobile-terminal flows are load-sensitive (the disconnect
// test hit the 60s config timeout twice under system load in v52's
// verification, ~3s clean). The bump used to sit inside the first test
// only; it now covers the whole file — the v46 F7 precedent.
test.beforeEach(() => {
  test.setTimeout(120_000);
});

test('mobile position editor, partial close, full close and alerts navigation', async ({page}) => {
  await page.goto('/?mode=demo'); await page.getByRole('button',{name:'Crypto',exact:true}).click();
  await page.getByRole('button',{name:'Open trading panel'}).click();
  let panel=page.locator('.fixed.inset-x-0').last();
  await panel.getByRole('button',{name:/^BUY/}).click();
  await page.getByRole('dialog',{name:'Confirm BUY Order'}).getByRole('button',{name:'Confirm BUY'}).click();
  await page.getByRole('button',{name:'Open trading panel'}).click(); panel=page.locator('.fixed.inset-x-0').last();
  await panel.getByRole('button',{name:/^Positions \(1\)/}).click();
  await expect(panel).toContainText('BTC/USDT'); await expect(panel).toContainText('Last mark:');
  await panel.getByRole('button',{name:'Modify / partial close'}).click();
  const edit=page.getByRole('dialog',{name:'Modify BTCUSD'}); await expect(edit).toBeFocused();
  await expect(edit.getByLabel('Take Profit')).toBeVisible(); await page.keyboard.press('Shift+Tab');
  await expect(edit.getByRole('button',{name:'Save Changes'})).toBeFocused();
  await edit.getByRole('button',{name:'Partial Close',exact:true}).click(); await edit.getByLabel(/Close Volume/).fill('0.05');
  page.once('dialog',d=>d.dismiss()); await edit.getByRole('button',{name:/Close 0.05/}).click(); await expect(edit).toBeVisible();
  page.once('dialog',d=>d.accept()); await edit.getByRole('button',{name:/Close 0.05/}).click(); await expect(edit).toHaveCount(0);
  await page.getByRole('button',{name:'Open trading panel'}).click(); panel=page.locator('.fixed.inset-x-0').last(); await panel.getByRole('button',{name:/^Positions \(1\)/}).click();
  await expect(panel).toContainText('0.05'); page.once('dialog',d=>d.dismiss()); await panel.getByRole('button',{name:'Close',exact:true}).click();
  await expect(panel).toContainText('0.05'); page.once('dialog',d=>d.accept()); await panel.getByRole('button',{name:'Close',exact:true}).click();
  await expect(panel).toContainText('No open positions'); await panel.getByRole('button',{name:'Alerts',exact:true}).click();
  await expect(panel).toContainText('No push or background delivery'); await panel.getByRole('button',{name:'Open price alerts'}).click();
  await expect(page.getByRole('heading',{name:'Crypto price alerts'})).toBeVisible();
});

test('order editor has a named modal, labeled input and Escape', async ({page})=>{
  await page.setViewportSize({width:1440,height:900});await page.goto('/?mode=demo'); await page.getByRole('button',{name:/^Crypto/}).click();
  const form=page.getByTestId('order-form');await form.getByRole('button',{name:'STOP',exact:true}).click(); await form.locator('input[type=number]').nth(1).fill('100000');
  await form.getByRole('button',{name:/Buy 0.1 BTC\/USDT/}).click();await page.getByRole('dialog',{name:'Confirm BUY Order'}).getByRole('button',{name:'Confirm BUY'}).click();
  await page.getByRole('button',{name:/Orders/}).first().click();const row=page.locator('tr').filter({hasText:'STOP'});await row.getByRole('button',{name:'Modify'}).click();
  const dialog=page.getByRole('dialog',{name:/Modify BUY STOP/});await expect(dialog).toBeFocused(); await expect(dialog.getByLabel('Price', {exact:true})).toBeVisible();
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(row.getByRole('button',{name:'Modify'})).toBeFocused();
});

test('mobile close is disabled when the position quote disconnects', async ({page})=>{
  await page.addInitScript(() => {
    type W = Window & { socket?: S; emit?: () => void; drop?: () => void }; const w=window as W;
    class S { onopen:(()=>void)|null=null; onclose:(()=>void)|null=null; onmessage:((e:{data:string})=>void)|null=null; onerror:(()=>void)|null=null; constructor(){w.socket=this;setTimeout(()=>this.onopen?.(),10)} close(){this.onclose?.()} }
    Object.defineProperty(window,'WebSocket',{value:S});w.emit=()=>w.socket?.onmessage?.({data:JSON.stringify({data:{s:'BTCUSDT',b:'100',a:'101'}})});
    // v53: keep the quote fresh on an interval until the drop. Emitting
    // only on demand raced the app's staleness window: under load the
    // steps between the freshness check and the BUY click outlived it,
    // the button stayed disabled, and the click burned the whole test
    // timeout (observed at both 60s and 120s).
    const iv=setInterval(()=>w.emit?.(),500);w.drop=()=>{clearInterval(iv);w.socket?.close()};
  });
  await page.route('https://data-api.binance.vision/api/v3/**', route => route.request().url().includes('/klines') ? route.fulfill({json:Array.from({length:100},(_,i)=>[Math.floor(Date.now()/3600000)*3600000-(99-i)*3600000,'100','102','99','101','12'])}) : route.fulfill({json:{bidPrice:'100',askPrice:'101'}}));
  await page.goto('/');await page.getByRole('button',{name:'Crypto',exact:true}).click();
  await expect(async () => { await page.evaluate(()=>(window as unknown as {emit:()=>void}).emit()); await expect(page.getByLabel('Selected pair stream status')).toContainText('Fresh pair quote', { timeout: 1_000 }); }).toPass({ timeout: 15_000 });
  await page.getByRole('button',{name:'Open trading panel'}).click();let panel=page.locator('.fixed.inset-x-0').last();await panel.getByRole('button',{name:/^BUY/}).click();
  await page.getByRole('dialog',{name:'Confirm BUY Order'}).getByRole('button',{name:'Confirm BUY'}).click();
  await page.getByRole('button',{name:'Open trading panel'}).click();panel=page.locator('.fixed.inset-x-0').last();await panel.getByRole('button',{name:/^Positions \(1\)/}).click();
  await expect(panel.getByRole('button',{name:'Close',exact:true})).toBeEnabled();await page.evaluate(()=>(window as unknown as {drop:()=>void}).drop());
  await expect(panel).toContainText('close unavailable'); await expect(panel.getByRole('button',{name:'Close',exact:true})).toBeDisabled();
  await panel.getByRole('button',{name:'Modify / partial close'}).click(); const edit=page.getByRole('dialog',{name:'Modify BTCUSD'});await expect(edit).toContainText('Unavailable');await expect(edit.getByRole('button',{name:'Disconnected'})).toBeDisabled();
});
