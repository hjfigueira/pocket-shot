import { expect, test } from '@playwright/test';
import { createRoom, joinAsPlayer, joinWithId } from './helpers.js';

test('a narrator gives a player a new User ID as text; the player enters it and gets their own', async ({
  browser,
}) => {
  const narratorContext = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const narrator = await narratorContext.newPage();
  const code = await createRoom(narrator, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');

  await narrator.getByRole('button', { name: /^Ana \(/ }).click();
  await narrator.getByRole('button', { name: 'New key' }).click();
  await narrator.getByRole('button', { name: 'Tap again to confirm' }).click();

  const screen = narrator.locator('.keyscreen');
  await expect(screen.getByText('Give this ID only to the person who plays Ana. It is shown only now.')).toBeVisible();
  await expect(screen.getByText('It works once: when they enter it, they get their own ID.')).toBeVisible();
  await expect(screen.getByRole('button')).toHaveText(['Copy', 'Close']);
  await expect(screen.locator('svg.qr')).toHaveCount(0);
  const issued = await screen.locator('.ks-id').innerText();
  await screen.getByRole('button', { name: 'Copy' }).click();
  await expect(screen.getByRole('status')).toHaveText('ID copied');
  expect(await narrator.evaluate(() => navigator.clipboard.readText())).toBe(issued);
  await expect(phone.getByText('This key is no longer valid.')).toBeVisible();

  const newPhone = await (await browser.newContext()).newPage();
  await joinWithId(newPhone, code, issued);
  const own = newPhone.locator('.keyscreen');
  await expect(own.getByText('This is a new User ID. Your old one no longer works.')).toBeVisible();
  await expect(own.locator('.ks-id')).not.toHaveText(issued);
});
