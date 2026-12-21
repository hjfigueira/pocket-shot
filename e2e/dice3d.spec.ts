import { expect, test } from '@playwright/test';
import { createRoom, joinAsPlayer } from './helpers.js';

/**
 * Regression: the 3D dice toggle used the selector `[data-a=3ddice]`, which is invalid
 * (a value starting with a digit must be quoted). It threw inside drawMenu and broke the
 * whole room render, so the menu never opened. These tests open the menu and use the toggle.
 */

test('the menu opens from the cog button and has the 3D dice toggle', async ({ browser }) => {
  const gm = await (await browser.newContext()).newPage();
  const code = await createRoom(gm, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');

  const menuButton = phone.getByRole('button', { name: 'Menu' });
  await menuButton.click();

  const menu = phone.locator('.menu');
  await expect(menu).toBeVisible();
  await expect(menu).toHaveClass(/open/);

  // the toggle is rendered and checkable
  const toggle = phone.locator('[data-a="3ddice"]');
  await expect(toggle).toBeVisible();
  await toggle.check();
  await expect(toggle).toBeChecked();

  // the choice is persisted
  const stored = await phone.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('pocket-shot:settings') ?? '{}') as { threeDdice?: boolean };
    return s.threeDdice;
  });
  expect(stored).toBe(true);

  // narrators do not roll, so their menu has no toggle
  await gm.getByRole('button', { name: 'Menu' }).click();
  await expect(gm.locator('.menu')).toHaveClass(/open/);
  await expect(gm.locator('[data-a="3ddice"]')).toHaveCount(0);
});

test('with 3D dice on, picking two attributes shows the dice overlay and the button rolls', async ({ browser }) => {
  const gm = await (await browser.newContext()).newPage();
  const code = await createRoom(gm, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');

  // enable the toggle
  await phone.getByRole('button', { name: 'Menu' }).click();
  await phone.locator('[data-a="3ddice"]').check();
  await phone.getByRole('button', { name: 'Menu' }).click(); // close the menu

  // pick two attributes
  await phone.getByRole('button', { name: 'Pick to roll: Recollection' }).click();
  await phone.getByRole('button', { name: 'Pick to roll: Acuity' }).click();

  // the dice overlay appears with a canvas the dice are drawn on
  const overlay = phone.locator('.dice3d-overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay.locator('.dice3d-canvas')).toBeVisible();
  await expect(overlay.getByRole('button', { name: 'Roll' })).toBeVisible();

  // the button rolls: the dice settle and the roll is broadcast
  // (a random throw takes 2-4 s, longer where a CI machine without a GPU draws few frames)
  await overlay.getByRole('button', { name: 'Roll' }).click();
  await expect(overlay).toBeHidden({ timeout: 15_000 });
  await expect(phone.locator('.rollcard').first()).toBeVisible();
});

test('with 3D dice off, picking two attributes rolls without the overlay', async ({ browser }) => {
  const gm = await (await browser.newContext()).newPage();
  const code = await createRoom(gm, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');

  // the toggle starts off
  await phone.getByRole('button', { name: 'Menu' }).click();
  await expect(phone.locator('[data-a="3ddice"]')).not.toBeChecked();
  await phone.getByRole('button', { name: 'Menu' }).click();

  // pick two attributes: the normal roll happens, no overlay
  await phone.getByRole('button', { name: 'Pick to roll: Recollection' }).click();
  await phone.getByRole('button', { name: 'Pick to roll: Acuity' }).click();

  await expect(phone.locator('.dice3d-overlay')).toHaveCount(0);
  await expect(phone.locator('.rollcard').first()).toBeVisible();
});
