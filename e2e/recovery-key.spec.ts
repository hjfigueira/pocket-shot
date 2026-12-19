import { expect, test } from '@playwright/test';
import { closeKeyScreen, createRoom, joinAsPlayer, recoveryLink } from './helpers.js';

test('a new narrator sees their recovery key with the warning', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Your name').fill('Rui');
  await page.getByText('Narrator', { exact: true }).click();
  await page.getByRole('button', { name: 'Create room' }).click();
  const screen = page.locator('.keyscreen');
  await expect(screen.getByText(/Don.t share this QR code/)).toBeVisible();
  await expect(screen.locator('svg.qr')).toBeVisible();
  await closeKeyScreen(page);
});

test('a player joins and the narrator sees them', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const player = await (await browser.newContext()).newPage();
  await joinAsPlayer(player, code, 'Ana');
  await expect(narrator.locator('.avatars .av')).toHaveCount(2);
});

test('a recovery link moves the character to a new device', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');
  const link = await recoveryLink(phone, code, 'player');

  const tablet = await (await browser.newContext()).newPage();
  await tablet.goto(link);
  await expect(
    tablet.locator('.keyscreen').getByText('This is a new key. Your old printout no longer works.'),
  ).toBeVisible();
  await expect(phone.getByText('This key is no longer valid.')).toBeVisible();

  // the printed key was used up
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(link);
  await expect(stranger.getByText('This key is no longer valid.')).toBeVisible();
});
