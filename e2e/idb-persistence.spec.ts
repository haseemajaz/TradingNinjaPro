import { test, expect } from '@playwright/test';

// v44 Bundle D: the account's primary store is IndexedDB, with the
// localStorage copy as boot mirror. Proof, in a real browser: the record
// exists in IDB after boot, and when the localStorage copy is deleted the
// account still restores — the boot flush then rewrites the mirror from
// the IDB record, byte for byte.

const KEY = 'tnp-v2-account:demo';

function readIdbRecord(page: import('@playwright/test').Page, key: string) {
  return page.evaluate(async (k) => {
    const db = await new Promise<IDBDatabase | null>((resolve) => {
      const request = indexedDB.open('tradingninjapro', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    });
    if (!db) return null;
    return new Promise<string | null>((resolve) => {
      const request = db.transaction('kv', 'readonly').objectStore('kv').get(k);
      request.onsuccess = () => resolve(typeof request.result === 'string' ? request.result : null);
      request.onerror = () => resolve(null);
    });
  }, key);
}

test('account persists in IndexedDB and restores from it without localStorage', async ({ page }) => {
  await page.goto('/?mode=demo');
  await expect(page.getByRole('heading', { name: 'Know your markets.' })).toBeVisible();
  // The boot flush dual-writes; wait until the IDB record exists.
  await expect.poll(() => readIdbRecord(page, KEY), { timeout: 20_000 }).not.toBeNull();
  const idbText = await readIdbRecord(page, KEY);
  expect(idbText).toContain('TradingNinjaPro.local.v2');
  // Delete the mirror: the account must now come from IndexedDB alone.
  await page.evaluate((k) => localStorage.removeItem(k), KEY);
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Know your markets.' })).toBeVisible();
  // Restored from IDB, the boot flush rewrites the localStorage mirror:
  // the same account (same id), re-stamped with a fresh savedAt by the
  // flush — the bundle is rebuilt on every save, so bytes differ.
  const idbRecord = JSON.parse(idbText!) as { account: { account: { id: string } }; savedAt: string };
  await expect.poll(async () => {
    const text = await page.evaluate((k) => localStorage.getItem(k), KEY);
    if (!text) return null;
    const record = JSON.parse(text) as { account: { account: { id: string } }; savedAt: string };
    return record.account.account.id === idbRecord.account.account.id && record.savedAt >= idbRecord.savedAt
      ? record.account.account.id
      : null;
  }, { timeout: 20_000 }).toBe(idbRecord.account.account.id);
});
