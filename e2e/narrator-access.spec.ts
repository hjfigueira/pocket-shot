import { expect, test } from '@playwright/test';
import { createRoom, entered, joinAsPlayer } from './helpers.js';

test('a narrator sees "Joined", has no "New key", and can revoke and restore access', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');

  const card = narrator.locator('.pop');
  await narrator.getByRole('button', { name: /^Ana \(/ }).click();
  await expect(card.locator('.minfo')).toContainText(/Joined \d+ \w+ \d{4}/);
  await expect(card).not.toContainText('Key created');
  await expect(card.getByRole('button')).toHaveText(['View sheet', 'Revoke access', 'Delete character']);

  await card.getByRole('button', { name: 'Revoke access' }).click();
  await card.getByRole('button', { name: 'Tap again to confirm' }).click();
  await expect(phone.getByText('The narrator removed your access to this room.')).toBeVisible();

  // the same User ID cannot come back while revoked
  await phone.locator('.recent .go').first().click();
  await expect(phone.locator('body')).toHaveClass('home');
  await expect(phone.getByText('The narrator removed your access to this room.')).toBeVisible();

  await narrator.getByRole('button', { name: /^Ana \(/ }).click();
  await expect(card.getByText('No access')).toBeVisible();
  await card.getByRole('button', { name: 'Restore access' }).click();
  await card.getByRole('button', { name: 'Tap again to confirm' }).click();
  await narrator.getByRole('button', { name: /^Ana \(/ }).click();
  await expect(card.getByText('No access')).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Revoke access' })).toBeVisible();

  await phone.locator('.recent .go').first().click();
  await entered(phone);
  await expect(phone.locator('input[data-k=name]')).toHaveValue('Ana');
});
