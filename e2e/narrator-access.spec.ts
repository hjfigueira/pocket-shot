import { expect, test, type Page } from '@playwright/test';
import { createRoom, entered, joinAsPlayer, joinWithId, openIdField, openJoinBox, userIdOf } from './helpers.js';

test('a narrator sees "Joined", has no "New key", and can revoke and restore access', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');

  const card = narrator.locator('.pop');
  await narrator.getByRole('button', { name: /^Ana \(/ }).click();
  await expect(card.locator('.minfo')).toContainText(/Joined \d+ \w+ \d{4}/);
  await expect(card).not.toContainText('Key created');
  await expect(card.getByRole('button')).toHaveText([
    'View sheet',
    'Make narrator',
    'Revoke access',
    'Delete character',
  ]);

  await card.getByRole('button', { name: 'Revoke access' }).click();
  await card.getByRole('button', { name: 'Tap again to confirm' }).click();
  await expect(phone.getByText('The narrator removed your access to this room.')).toBeVisible();

  // the same User ID cannot come back while revoked
  await phone.getByRole('button', { name: 'Join a room' }).click();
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

  await phone.getByRole('button', { name: 'Join a room' }).click();
  await phone.locator('.recent .go').first().click();
  await entered(phone);
  await expect(phone.locator('input[data-k=name]')).toHaveValue('Ana');
});

/** Opens the narrator's card of a member and confirms the action. */
async function changeRole(narrator: Page, name: string, action: 'Make narrator' | 'Make player') {
  await narrator.getByRole('button', { name: new RegExp(`^${name} \\(`) }).click();
  const card = narrator.locator('.pop');
  await card.getByRole('button', { name: action }).click();
  await card.getByRole('button', { name: 'Tap again to confirm' }).click();
}

test('a player made narrator changes on every device, has one recent room, and gets the sheet back', async ({
  browser,
}) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');
  const tablet = await (await browser.newContext()).newPage();
  await joinWithId(tablet, code, await userIdOf(phone));
  await entered(tablet);

  // the change to the sheet is still waiting to be sent when the role changes
  const notes = phone.getByRole('textbox', { name: 'Notes' });
  await narrator.getByRole('button', { name: /^Ana \(/ }).click();
  await narrator.locator('.pop').getByRole('button', { name: 'Make narrator' }).click();
  await notes.fill('Owes Rui a favour');
  await narrator.locator('.pop').getByRole('button', { name: 'Tap again to confirm' }).click();

  for (const page of [phone, tablet]) {
    await expect(page.locator('.av.me')).toHaveAttribute('aria-label', 'Ana (Narrator, online)');
    await expect(page.locator('body')).toHaveClass(/in-room/);
    await expect(page.locator('.keyscreen')).toHaveCount(0);
  }
  await expect(narrator.locator('input[data-k=name]')).toHaveCount(0);
  const entries = await phone.evaluate(() =>
    Object.keys(JSON.parse(localStorage.getItem('pocket-shot:rooms') ?? '{}') as object),
  );
  expect(entries).toEqual([`${code}:gm`]);

  // Ana can change nobody here: Rui created the room, and she has no card of her own with a role
  await phone.getByRole('button', { name: /^Rui \(/ }).click();
  await expect(phone.locator('.pop')).toBeVisible();
  await expect(phone.locator('.pop').getByRole('button', { name: /^Make/ })).toHaveCount(0);
  await narrator.locator('.av.me').click();
  await expect(narrator.locator('.pop').getByRole('button', { name: /^Make/ })).toHaveCount(0);

  await changeRole(narrator, 'Ana', 'Make player');
  for (const page of [phone, tablet]) {
    await expect(page.locator('.av.me')).toHaveAttribute('aria-label', 'Ana (Player, online)');
    await expect(page.locator('input[data-k=name]')).toHaveValue('Ana');
    await expect(page.getByRole('textbox', { name: 'Notes' })).toHaveValue('Owes Rui a favour');
  }
  await expect(narrator.getByRole('textbox', { name: 'Notes' })).toHaveValue('Owes Rui a favour');
  await expect(narrator.locator('.avatars .av')).toHaveCount(2);

  // the recent room opens in the new role
  await openJoinBox(phone);
  await expect(phone.locator('.recent .go')).toHaveText([`${code}Ana · player`]);
  await phone.locator('.recent .go').click();
  await entered(phone);
  await expect(phone.locator('.av.me')).toHaveAttribute('aria-label', 'Ana (Player, online)');
  await phone.goBack();
  await expect(phone).toHaveURL('/');
});

test('a player cannot change a role; a player whose tab outlived "Forget this User ID" still follows a change', async ({
  browser,
}) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const device = await browser.newContext();
  const tab = await device.newPage();
  await joinAsPlayer(tab, code, 'Ana');
  const anaId = await userIdOf(tab);
  await tab.getByRole('button', { name: /^Rui \(/ }).click();
  await expect(tab.locator('.pop')).toBeVisible();
  await expect(tab.locator('.pop').getByRole('button', { name: /^Make/ })).toHaveCount(0);

  const home = await device.newPage();
  await home.goto('/');
  await openIdField(home);
  await home.getByRole('button', { name: 'Forget this User ID' }).click();
  await home.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(home.getByLabel('User ID')).not.toHaveValue(anaId);

  for (const [action, role] of [
    ['Make narrator', 'Narrator'],
    ['Make player', 'Player'],
  ] as const) {
    await changeRole(narrator, 'Ana', action);
    await expect(tab.locator('.av.me')).toHaveAttribute('aria-label', `Ana (${role}, online)`);
  }
  await expect(narrator.locator('.avatars .av')).toHaveCount(2);
  // the forgotten ID and its room are not written back
  expect(await userIdOf(tab)).not.toBe(anaId);
  expect(await tab.evaluate(() => localStorage.getItem('pocket-shot:rooms') ?? '{}')).toBe('{}');
});

test('a character made with a typed User ID follows a change of role; the device keeps its own ID', async ({
  browser,
}) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinWithId(phone, code, '0b1c2d3e-4f50-4617-8899-aabbccddeeff');
  await entered(phone);
  const ownId = await userIdOf(phone);
  for (const [action, role] of [
    ['Make narrator', 'Narrator'],
    ['Make player', 'Player'],
  ] as const) {
    await changeRole(narrator, 'Player', action);
    await expect(phone.locator('.av.me')).toHaveAttribute('aria-label', `Player (${role}, online)`);
    await expect(narrator.locator('.avatars .av')).toHaveCount(2);
    expect(await userIdOf(phone)).toBe(ownId);
  }
});
