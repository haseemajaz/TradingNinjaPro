import { test, expect } from '@playwright/test';

// The session's two safety gates, exercised in a real browser (v45 F2).
// Both protect the same thing — the account must never be overwritten by
// a tab that does not own it, or silently replaced when its stored
// record cannot be validated — and Bundle C changed the boot path inside
// both, so they are guarded end to end from here on.

test('a second tab gets the busy state, then takes over once the owner closes', async ({ context }) => {
  test.setTimeout(120_000);
  const owner = await context.newPage();
  await owner.goto('/?mode=demo');
  await expect(owner.getByRole('heading', { name: 'Know your markets.' })).toBeVisible({ timeout: 20_000 });

  const second = await context.newPage();
  await second.goto('/?mode=demo');
  await expect(second.getByRole('heading', { name: 'Local account unavailable' })).toBeVisible({ timeout: 20_000 });
  await expect(second.getByText(/open in another tab/)).toBeVisible();

  // The busy tab is not a dead end (v45 F8): its read-only mirror reads
  // the owner's saved account straight from storage — the fresh account
  // shows its $100,000 balance — without holding the lock or writing.
  await second.getByRole('button', { name: 'View a read-only copy of the account' }).click();
  await expect(second.getByText(/Read-only copy/)).toBeVisible({ timeout: 15_000 });
  await expect(second.getByText('$100,000.00')).toBeVisible();

  // Once the owner is gone the lock is free; a reload here must boot the
  // account normally instead of staying busy forever.
  await owner.close();
  await second.reload();
  await expect(second.getByRole('heading', { name: 'Know your markets.' })).toBeVisible({ timeout: 20_000 });
  await expect(second.getByRole('heading', { name: 'Local account unavailable' })).toHaveCount(0);
});

test('a corrupt stored record blocks boot instead of being silently replaced', async ({ page }) => {
  test.setTimeout(120_000);
  // Seed the mirror with an unreadable record before the app boots. The
  // IndexedDB store is empty in a fresh context, so reconciliation sees
  // exactly one candidate — unreadable — and must choose "blocked".
  await page.addInitScript(() => {
    localStorage.setItem('tnp-v2-account:demo', '{"savedAt":"2026-01-01T00:00:00.000Z","account":');
  });
  await page.goto('/?mode=demo');
  await expect(page.getByRole('heading', { name: 'Local account unavailable' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/could not be validated/)).toBeVisible();
  await expect(page.getByText(/has not been overwritten/)).toBeVisible();
});
