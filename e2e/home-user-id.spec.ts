import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { closeKeyScreen, createRoom, joinAsPlayer, joinWithId, userIdOf } from './helpers.js';

/** A room with narrator Rui (on his own device) and player Ana on `page`; returns the room code and Ana's ID. */
async function roomWithAna(browser: Browser, page: Page) {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  await joinAsPlayer(page, code, 'Ana');
  return { code, anaId: await userIdOf(page, code, 'player') };
}

async function top(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('not visible');
  return box.y;
}

test('the field sits below the room code, above the round buttons, with its hint', async ({ page }) => {
  await page.goto('/');
  const uidTop = await top(page.getByLabel('User ID'));
  expect(uidTop).toBeGreaterThan(await top(page.getByLabel('Room code')));
  expect(await top(page.getByRole('button', { name: 'Show app QR' }))).toBeGreaterThan(uidTop);
  await expect(page.getByText('Your recovery key for this room. Don’t share it.')).toBeVisible();
  await expect(page.getByLabel('User ID')).toHaveAttribute('autocomplete', 'off');
  await expect(page.getByLabel('User ID')).toHaveAttribute('spellcheck', 'false');
  await expect(page.getByLabel('User ID')).toHaveAttribute('autocapitalize', 'none');
});

test('the field is labelled in Portuguese', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'PT' }).click();
  await expect(page.getByLabel('ID do usuário')).toBeVisible();
});

test('the prefill follows the room code and the role; Join with it is an ordinary return', async ({
  browser,
  page,
}) => {
  const { code, anaId } = await roomWithAna(browser, page);
  await page.goto('/');
  const uid = page.getByLabel('User ID');
  await page.getByLabel('Room code').fill(code.slice(0, 4));
  await expect(uid).toHaveValue('');
  await page.getByLabel('Room code').fill(code);
  await expect(uid).toHaveValue(anaId);
  await page.getByText('Narrator', { exact: true }).click();
  await expect(uid).toHaveValue('');
  await page.getByText('Player', { exact: true }).click();
  await expect(uid).toHaveValue(anaId);
  await page.getByLabel('Room code').fill('WXYZ6789');
  await expect(uid).toHaveValue('');

  await page.goto(`/r/${code}`);
  await expect(page.getByLabel('User ID')).toHaveValue(anaId);
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.locator('.codechip')).toBeVisible();
  await expect(page.locator('.keyscreen')).toHaveCount(0);
  expect(await userIdOf(page, code, 'player')).toBe(anaId);
});

test('a typed User ID is kept when the name changes', async ({ page }) => {
  await page.goto('/r/ABCD2345');
  await page.getByLabel('User ID').fill('something typed');
  await page.getByLabel('Your name').fill('Bia');
  await expect(page.getByLabel('User ID')).toHaveValue('something typed');
});

test('a malformed User ID is caught on the device', async ({ page }) => {
  await page.goto('/r/ABCD2345');
  for (const value of ['ana', '3f2a9c1e-7b4d', '3f2a9c1e-7b4d-4e8a-9f0c-zz']) {
    await page.getByLabel('User ID').fill(value);
    await page.getByRole('button', { name: 'Join' }).click();
    await expect(page.getByText('This is not a valid User ID.')).toBeVisible();
    await expect(page.getByLabel('Room code')).toBeVisible();
  }
});

test('emptying the field asks first; Cancel refills it, Confirm joins as a new character', async ({
  browser,
  page,
}) => {
  const { code, anaId } = await roomWithAna(browser, page);
  await page.goto(`/r/${code}`);
  await page.getByLabel('Your name').fill('Caio');
  await page.getByLabel('User ID').fill('');
  await page.getByRole('button', { name: 'Join' }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toHaveText(
    /Join as a new character\? Ana stays in the room, but this device forgets their User ID\./,
  );
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByLabel('User ID')).toHaveValue(anaId);
  expect(await userIdOf(page, code, 'player')).toBe(anaId);

  await page.getByLabel('User ID').fill('');
  await page.getByRole('button', { name: 'Join' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Join as a new character' }).click();
  const screen = page.locator('.keyscreen');
  await expect(screen.locator('.ks-name')).toHaveText('Caio');
  await expect(screen.locator('.ks-id')).not.toHaveText(anaId);
  await closeKeyScreen(page);
  const caioId = await userIdOf(page, code, 'player');
  await page.goto(`/r/${code}`);
  await expect(page.getByLabel('User ID')).toHaveValue(caioId);
});

test('a User ID typed in capitals without hyphens works, and a narrator ID switches the role', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const ruiId = await userIdOf(narrator, code, 'gm');

  const phone = await (await browser.newContext()).newPage();
  await phone.goto('/');
  await phone.getByText('Player', { exact: true }).click();
  await joinWithId(phone, code, `  ${ruiId.toUpperCase().replace(/-/g, '')} `);
  // the creator's ID is not used up, so there is no new ID to show
  await expect(phone.locator('.codechip')).toBeVisible();
  expect(await userIdOf(phone, code, 'gm')).toBe(ruiId);

  await phone.goto(`/r/${code}`);
  await expect(phone.getByRole('radio', { name: /Narrator/ })).toBeChecked();
  await expect(phone.getByLabel('User ID')).toHaveValue(ruiId);
});

test('the home field fits a 360 px phone', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 640 } })).newPage();
  await page.goto('/r/ABCD2345');
  await page.getByLabel('User ID').fill('3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const uid = page.getByLabel('User ID');
  expect(await uid.evaluate((el: HTMLInputElement) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
