import { expect, test } from '@playwright/test';
import { closeKeyScreen, createRoom, joinAsPlayer, joinWithId, userIdOf } from './helpers.js';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// one room for all key screen checks: room creation is rate-limited per address, and every UI test shares one
test('a new narrator sees their User ID as text with the warning, Copy and Close, on a 360 px phone', async ({
  browser,
}) => {
  const context = await browser.newContext({
    permissions: ['clipboard-read', 'clipboard-write'],
    viewport: { width: 360, height: 640 },
  });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Rui');
  await page.getByText('Narrator', { exact: true }).click();
  await page.getByRole('button', { name: 'Create room' }).click();
  const screen = page.locator('.keyscreen');
  await expect(screen.getByText(/Don.t share your User ID\. It is your recovery key for this room/)).toBeVisible();
  await expect(screen.locator('.ks-id')).toHaveText(UUID_V4);
  await expect(screen.locator('svg.qr')).toHaveCount(0);
  await expect(screen.getByRole('button')).toHaveText(['Copy', 'Close']);
  expect(await screen.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const id = await screen.locator('.ks-id').innerText();
  expect(page.url()).not.toContain(id);

  await screen.getByRole('button', { name: 'Copy' }).click();
  await expect(screen.getByRole('status')).toHaveText('ID copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(id);
  await closeKeyScreen(page);
});

test('a player joins and the narrator sees them', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const player = await (await browser.newContext()).newPage();
  await joinAsPlayer(player, code, 'Ana');
  await expect(narrator.locator('.avatars .av')).toHaveCount(2);
});

test('a typed User ID moves the character to a new device, once', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');
  const id = await userIdOf(phone, code, 'player');

  const tablet = await (await browser.newContext()).newPage();
  await joinWithId(tablet, code, id);
  const screen = tablet.locator('.keyscreen');
  await expect(screen.getByText('This is a new User ID. Your old one no longer works.')).toBeVisible();
  await expect(screen.locator('.ks-id')).not.toHaveText(id);
  await expect(phone.getByText('This key is no longer valid.')).toBeVisible();

  // the written-down ID was used up
  const stranger = await (await browser.newContext()).newPage();
  await joinWithId(stranger, code, id);
  await expect(stranger.getByText('This key is no longer valid.')).toBeVisible();
  await expect(stranger.getByRole('button', { name: 'Join as a new character' })).toBeVisible();
});

test('an old recovery link fills the home screen, and Join recovers once', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');
  const id = await userIdOf(phone, code, 'player');

  const scanner = await (await browser.newContext()).newPage();
  await scanner.goto(`/r/${code}#k=${id}`);
  await expect(scanner.getByLabel('Room code')).toHaveValue(code);
  await expect(scanner.getByLabel('User ID')).toHaveValue(id);
  expect(new URL(scanner.url()).hash).toBe('');
  await expect(scanner.locator('.keyscreen')).toBeHidden();

  await scanner.getByRole('button', { name: 'Join' }).click();
  await expect(
    scanner.locator('.keyscreen').getByText('This is a new User ID. Your old one no longer works.'),
  ).toBeVisible();

  const again = await (await browser.newContext()).newPage();
  await again.goto(`/r/${code}#k=${id}`);
  await again.getByRole('button', { name: 'Join' }).click();
  await expect(again.getByText('This key is no longer valid.')).toBeVisible();
});
