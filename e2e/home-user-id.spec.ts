import { expect, test, type Browser, type Page, type WebSocketRoute } from '@playwright/test';
import {
  createRoom,
  entered,
  joinAsPlayer,
  joinButton,
  joinWithId,
  openIdField,
  openJoinBox,
  userIdOf,
} from './helpers.js';

/** A room with narrator Rui (on his own device) and player Ana on `page`; returns the room code and Ana's ID. */
async function roomWithAna(browser: Browser, page: Page) {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  await joinAsPlayer(page, code, 'Ana');
  return { code, narrator, anaId: await userIdOf(page) };
}

test('the User ID is one closed line that opens the whole ID, "Copy" and "Forget this User ID"', async ({
  browser,
}) => {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  await page.goto('/');
  const id = await userIdOf(page);
  const line = page.getByRole('button', { name: `User ID ${id.slice(0, 8)}…` });
  await expect(line).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByLabel('User ID')).toHaveCount(0);

  await line.click();
  await expect(line).toHaveAttribute('aria-expanded', 'true');
  const uid = page.getByLabel('User ID');
  await expect(uid).toHaveValue(id);
  await expect(uid).toHaveAttribute('autocomplete', 'off');
  await expect(uid).toHaveAttribute('spellcheck', 'false');
  await expect(uid).toHaveAttribute('autocapitalize', 'none');
  await expect(page.getByRole('button', { name: 'Forget this User ID' })).toBeVisible();
  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('alert')).toHaveText('ID copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(id);
});

test('the field shows the device ID whatever the code; Join returns', async ({ browser, page }) => {
  const { code, narrator, anaId } = await roomWithAna(browser, page);
  await openJoinBox(page);
  const uid = await openIdField(page);
  await page.getByLabel('Room code').fill('WXYZ6789');
  await expect(uid).toHaveValue(anaId);
  await page.getByLabel('Room code').fill(code);
  await joinButton(page).click();
  await expect(page.locator('.avatars .av.me')).toBeVisible();
  await expect(page.locator('.keyscreen')).toHaveCount(0);
  await expect(page.locator('input[data-k=name]')).toHaveValue('Ana');
  expect(await userIdOf(page)).toBe(anaId);
  await expect(narrator.locator('.avatars .av')).toHaveCount(2);
});

test('a malformed User ID is caught on the device and kept in the field', async ({ page }) => {
  await openJoinBox(page, 'Ana');
  const ownId = await userIdOf(page);
  const uid = await openIdField(page);
  for (const value of ['ana', '3f2a9c1e-7b4d', '3f2a9c1e-7b4d-4e8a-9f0c-zz']) {
    await uid.fill(value);
    await page.getByLabel('Room code').fill('ABCD2345');
    await joinButton(page).click();
    await expect(page.getByRole('alert')).toHaveText('This is not a valid User ID.');
    await expect(uid).toBeFocused();
    await expect(uid).toHaveValue(value);
  }
  expect(await userIdOf(page)).toBe(ownId);
});

test('a User ID typed in capitals without hyphens works, and the role it has in the room wins', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const ruiId = await userIdOf(narrator);

  const phone = await (await browser.newContext()).newPage();
  await joinWithId(phone, code, `  ${ruiId.toUpperCase().replace(/-/g, '')} `);
  await expect(phone.locator('.avatars .av.me.gm')).toBeVisible();
  await expect(phone.locator('.keyscreen')).toHaveCount(0);
  expect(await userIdOf(phone)).toBe(ruiId);
  await expect(narrator.locator('.avatars .av')).toHaveCount(1);

  await phone.goto('/');
  await expect(await openIdField(phone)).toHaveValue(ruiId);
});

test('the field fits a 360 px phone', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 640 } })).newPage();
  await page.goto('/');
  const uid = await openIdField(page);
  await uid.fill('3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await uid.evaluate((el: HTMLInputElement) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

/** What this device keeps in localStorage for the app, without the prefix. */
const storedKeys = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('pocket-shot:'))
      .map((k) => k.slice('pocket-shot:'.length))
      .sort(),
  );

test('a device can forget its User ID; cancelling keeps it; the written-down ID gets the character back', async ({
  browser,
  page,
}) => {
  const forget = page.getByRole('button', { name: 'Forget this User ID' });
  const { code, anaId } = await roomWithAna(browser, page);
  // a room still on an old per-room key goes too
  await page.evaluate(() => {
    const rooms = JSON.parse(localStorage.getItem('pocket-shot:rooms') ?? '{}') as Record<string, object>;
    rooms['WXYZ6789:player'] = { code: 'WXYZ6789', role: 'player', name: 'Bia', token: 'old-room-key', lastAt: 1 };
    localStorage.setItem('pocket-shot:rooms', JSON.stringify(rooms));
  });

  await openJoinBox(page);
  await expect(page.locator('.recent .go')).toHaveCount(2);
  const uid = await openIdField(page);
  await forget.click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText(
    'This device forgets your User ID and its Recent rooms. Without the ID written down you cannot get back in. Forget it?',
  );
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(uid).toHaveValue(anaId);

  await forget.click();
  await ask.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.locator('.recent')).toHaveCount(0);
  await expect(page.getByLabel('Your name')).toHaveValue('Ana');
  const newId = await userIdOf(page);
  expect(newId).not.toBe(anaId);
  await expect(uid).toHaveValue(newId);
  expect((await storedKeys(page)).filter((k) => /^(idchange|rooms|gmkeys|sheet:)/.test(k))).toEqual([]);

  await joinWithId(page, code, anaId);
  await entered(page);
  await expect(page.locator('input[data-k=name]')).toHaveValue('Ana');
});

test('forgetting the User ID in Portuguese keeps the language', async ({ browser, page }) => {
  const { anaId } = await roomWithAna(browser, page);
  await page.goto('/');
  await openIdField(page);
  await page.getByRole('button', { name: 'PT' }).click();
  await page.getByRole('button', { name: 'Esquecer este ID' }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText(
    'Este aparelho esquece seu ID do usuário e as salas recentes. Sem o ID anotado você não consegue voltar. Esquecer?',
  );
  await ask.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByLabel('ID do usuário')).not.toHaveValue(anaId);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Criar uma sala' })).toBeVisible();
});

test('an open tab keeps playing after another tab forgot the User ID, and never writes it back', async ({
  browser,
}) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const context = await browser.newContext();
  const tab = await context.newPage();
  const sockets: WebSocketRoute[] = [];
  await tab.routeWebSocket('**/ws', (ws) => {
    ws.connectToServer();
    sockets.push(ws);
  });
  await joinAsPlayer(tab, code, 'Ana');
  const anaId = await userIdOf(tab);

  const home = await context.newPage();
  await home.goto('/');
  const uid = await openIdField(home);
  await home.getByRole('button', { name: 'Forget this User ID' }).click();
  await home.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(uid).not.toHaveValue(anaId);
  const newId = await userIdOf(home);

  // the connection drops and comes back: the same character, and nothing saved
  const before = sockets.length;
  await sockets.at(-1)?.close();
  await expect.poll(() => sockets.length).toBeGreaterThan(before);
  await expect(tab.locator('.conn')).not.toHaveClass(/show/);
  await expect(narrator.locator('.avatars .av:not(.gm):not(.off)')).toHaveCount(1);
  await expect(narrator.locator('.avatars .av')).toHaveCount(2);
  const name = tab.locator('input[data-k=name]');
  await name.fill('Ana Maria');
  await expect(narrator.locator('input[data-k=name]')).toHaveValue('Ana Maria');
  expect((await storedKeys(tab)).filter((k) => /^(rooms|gmkeys)/.test(k))).toEqual([]);
  expect(await userIdOf(tab)).toBe(newId);

  await tab.getByRole('button', { name: 'Menu' }).click();
  await expect(tab.locator('.menu')).toHaveClass(/open/);
  await expect(tab.getByRole('button', { name: 'Change my User ID' })).toHaveCount(0);
});
