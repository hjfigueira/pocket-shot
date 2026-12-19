import { expect, test } from '@playwright/test';

test('the app QR opens full screen and closes with Escape', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Show app QR' }).click();
  const overlay = page.getByRole('dialog', { name: 'Pocket Shot QR code' });
  await expect(overlay).toBeVisible();
  await expect(overlay.locator('svg.qr')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(overlay).toBeHidden();
});

test('switching the language translates the home screen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'PT' }).click();
  await expect(page.getByRole('button', { name: 'Criar sala' })).toBeVisible();
});
