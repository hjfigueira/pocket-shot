import { expect, test } from '@playwright/test';
import { createRoom, entered, joinAsPlayer, joinWithId, openJoinBox } from './helpers.js';

const WRONG_ID = '0b1c2d3e-4f50-4617-8899-aabbccddeeff';

test("a new player's sheet opens on joining, narrators see it live, and it is kept", async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');

  await expect(phone.locator('input[data-k=name]')).toHaveValue('Ana');
  await expect(phone.getByRole('button', { name: 'Create my character sheet' })).toHaveCount(0);
  await expect(narrator.getByText('No sheet yet')).toHaveCount(0);
  await expect(narrator.locator('input[data-k=name]')).toHaveValue('Ana');

  await phone.getByRole('textbox', { name: 'Notes' }).fill('Lost a sister');
  await phone.getByRole('button', { name: 'Pick to roll: Recollection' }).click();
  await phone.getByRole('button', { name: 'Pick to roll: Acuity' }).click();
  await expect(narrator.locator('.rollcard').first()).toBeVisible();

  await openJoinBox(phone);
  await phone.locator('.recent .go').first().click();
  await entered(phone);
  await expect(phone.getByRole('textbox', { name: 'Notes' })).toHaveValue('Lost a sister');
});

test('where the character was not found: the button, not a sheet; narrators see "No sheet yet", then the sheet', async ({
  browser,
}) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinWithId(phone, code, WRONG_ID);
  await entered(phone);

  const create = phone.getByRole('button', { name: 'Create my character sheet' });
  await expect(create).toBeVisible();
  await expect(phone.locator('input[data-k=name]')).toHaveCount(0);
  await expect(phone.getByRole('button', { name: /^Pick to roll/ })).toHaveCount(0);
  await phone.getByRole('button', { name: 'Menu' }).click();
  await phone.getByRole('button', { name: 'Room rolls' }).click();
  await expect(phone.getByText('Nobody has rolled yet.')).toBeVisible();
  await phone.locator('.modal').getByRole('button', { name: 'Close' }).click();
  await expect(narrator.getByText('No sheet yet')).toBeVisible();

  // with a typed User ID no name is asked, so the new character has the stand-in one
  await create.click();
  await expect(phone.locator('input[data-k=name]')).toHaveValue('Player');
  await expect(create).toHaveCount(0);
  await expect(narrator.getByText('No sheet yet')).toHaveCount(0);
  await expect(narrator.locator('input[data-k=name]')).toHaveValue('Player');
});

test('the button and "No sheet yet" in Portuguese', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  await narrator.getByRole('button', { name: 'Menu' }).click();
  await narrator.getByRole('button', { name: 'PT' }).click();
  const phone = await (await browser.newContext()).newPage();
  await joinWithId(phone, code, WRONG_ID);
  await entered(phone);
  await phone.getByRole('button', { name: 'Menu' }).click();
  await phone.getByRole('button', { name: 'PT' }).click();
  await expect(phone.getByRole('button', { name: 'Criar minha ficha' })).toBeVisible();
  await expect(narrator.getByText('Sem ficha ainda')).toBeVisible();
});
