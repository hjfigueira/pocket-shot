import { test } from '@playwright/test';
import { createRoom, joinAsPlayer } from './helpers.js';

test('diagnose dice errors', async ({ browser }) => {
  const gm = await (await browser.newContext()).newPage();
  const code = await createRoom(gm, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  phone.on('console', (m) => console.log(`CONSOLE[${m.type()}]:`, m.text()));
  phone.on('pageerror', (e) => console.log('PAGEERROR:', e.message, '\n', e.stack));
  await joinAsPlayer(phone, code, 'Ana');
  await phone.getByRole('button', { name: 'Menu' }).click();
  await phone.locator('[data-a="3ddice"]').check();
  await phone.getByRole('button', { name: 'Menu' }).click();
  await phone.getByRole('button', { name: 'Pick to roll: Recollection' }).click();
  await phone.getByRole('button', { name: 'Pick to roll: Acuity' }).click();
  await phone.waitForTimeout(4000);
  console.log('overlay after pick:', await phone.locator('.dice3d-overlay').count());
  await phone.locator('.dice3d-overlay .dice3d-roll-btn').click();
  await phone.waitForTimeout(5000);
  console.log('overlay after roll:', await phone.locator('.dice3d-overlay').count());
  console.log('rollcard:', await phone.locator('.rollcard').count());
});
