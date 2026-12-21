import { expect, test } from '@playwright/test';
import { createRoom, entered, joinAsPlayer } from './helpers.js';

test('a new player sees the button, not a sheet; narrators see "No sheet yet", then the sheet live', async ({
  browser,
}) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana', { sheet: false });

  const create = phone.getByRole('button', { name: 'Create my character sheet' });
  await expect(create).toBeVisible();
  await expect(phone.locator('input[data-k=name]')).toHaveCount(0);
  await expect(phone.getByRole('button', { name: /^Pick to roll/ })).toHaveCount(0);
  await expect(phone.getByText('Your character in this room was not found.')).toHaveCount(0);
  await phone.getByRole('button', { name: 'Menu' }).click();
  await phone.getByRole('button', { name: 'Room rolls' }).click();
  await expect(phone.getByText('Nobody has rolled yet.')).toBeVisible();
  await phone.locator('.modal').getByRole('button', { name: 'Close' }).click();

  await expect(narrator.getByText('No sheet yet')).toBeVisible();

  await phone.goto('/');
  await phone.locator('.recent .go').first().click();
  await entered(phone);
  await expect(phone.getByRole('button', { name: 'Create my character sheet' })).toBeVisible();

  await phone.getByRole('button', { name: 'Create my character sheet' }).click();
  await expect(phone.locator('input[data-k=name]')).toHaveValue('Ana');
  await expect(phone.getByRole('button', { name: 'Create my character sheet' })).toHaveCount(0);
  await expect(narrator.getByText('No sheet yet')).toHaveCount(0);
  await expect(narrator.locator('input[data-k=name]')).toHaveValue('Ana');

  await phone.getByRole('textbox', { name: 'Notes' }).fill('Lost a sister');
  await phone.getByRole('button', { name: 'Pick to roll: Recollection' }).click();
  await phone.getByRole('button', { name: 'Pick to roll: Acuity' }).click();
  await expect(narrator.locator('.rollcard').first()).toBeVisible();

  await phone.goto('/');
  await phone.locator('.recent .go').first().click();
  await entered(phone);
  await expect(phone.getByRole('textbox', { name: 'Notes' })).toHaveValue('Lost a sister');
  await expect(phone.getByRole('button', { name: 'Create my character sheet' })).toHaveCount(0);
});

test('the button and "No sheet yet" in Portuguese', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  await narrator.getByRole('button', { name: 'Menu' }).click();
  await narrator.getByRole('button', { name: 'PT' }).click();
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana', { sheet: false });
  await phone.getByRole('button', { name: 'Menu' }).click();
  await phone.getByRole('button', { name: 'PT' }).click();
  await expect(phone.getByRole('button', { name: 'Criar minha ficha' })).toBeVisible();
  await expect(narrator.getByText('Sem ficha ainda')).toBeVisible();
});
