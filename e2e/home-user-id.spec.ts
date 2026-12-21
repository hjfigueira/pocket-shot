import { expect, test, type Browser, type Locator, type Page, type WebSocketRoute } from '@playwright/test';
import { createRoom, entered, joinAsPlayer, joinWithId, userIdOf } from './helpers.js';

/** A room with narrator Rui (on his own device) and player Ana on `page`; returns the room code and Ana's ID. */
async function roomWithAna(browser: Browser, page: Page) {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  await joinAsPlayer(page, code, 'Ana');
  return { code, narrator, anaId: await userIdOf(page) };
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
  await expect(page.getByText(/^Your User ID, the same in every room\. Don.t share it\.$/)).toBeVisible();
  await expect(page.getByLabel('User ID')).toHaveAttribute('autocomplete', 'off');
  await expect(page.getByLabel('User ID')).toHaveAttribute('spellcheck', 'false');
  await expect(page.getByLabel('User ID')).toHaveAttribute('autocapitalize', 'none');
});

test('the field and its hint in Portuguese', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'PT' }).click();
  await expect(page.getByLabel('ID do usuário')).toBeVisible();
  await expect(page.getByText('Seu ID do usuário, o mesmo em todas as salas. Não compartilhe.')).toBeVisible();
});

test('the field is empty on a new device, then shows the device ID whatever the code and role; Join returns', async ({
  browser,
  page,
}) => {
  await page.goto('/');
  await expect(page.getByLabel('User ID')).toHaveValue('');
  const { code, narrator, anaId } = await roomWithAna(browser, page);

  await page.goto('/');
  const uid = page.getByLabel('User ID');
  await expect(uid).toHaveValue(anaId);
  await page.getByLabel('Room code').fill('WXYZ6789');
  await expect(uid).toHaveValue(anaId);
  await page.getByText('Narrator', { exact: true }).click();
  await expect(uid).toHaveValue(anaId);
  await page.getByText('Player', { exact: true }).click();

  await page.goto(`/r/${code}`);
  await expect(page.getByLabel('Room code')).toHaveValue(code);
  await expect(page.getByLabel('User ID')).toHaveValue(anaId);
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.locator('.avatars .av.me')).toBeVisible();
  await expect(page.locator('.keyscreen')).toHaveCount(0);
  await expect(page.locator('input[data-k=name]')).toHaveValue('Ana');
  expect(await userIdOf(page)).toBe(anaId);
  await expect(narrator.locator('.avatars .av')).toHaveCount(2);
});

test('joining with an empty field uses the device ID and asks nothing', async ({ browser, page }) => {
  const { code, anaId } = await roomWithAna(browser, page);
  await page.goto(`/r/${code}`);
  await page.getByLabel('User ID').fill('');
  await page.getByRole('button', { name: 'Join' }).click();
  await entered(page);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.locator('input[data-k=name]')).toHaveValue('Ana');
  expect(await userIdOf(page)).toBe(anaId);
});

test('a typed User ID is kept when the name changes', async ({ page }) => {
  await page.goto('/r/ABCD2345');
  await page.getByLabel('User ID').fill('something typed');
  await page.getByLabel('Your name').fill('Bia');
  await expect(page.getByLabel('User ID')).toHaveValue('something typed');
});

test('a malformed User ID is caught on the device', async ({ page }) => {
  await page.goto('/r/ABCD2345');
  await page.getByLabel('Your name').fill('Bia');
  for (const value of ['ana', '3f2a9c1e-7b4d', '3f2a9c1e-7b4d-4e8a-9f0c-zz']) {
    await page.getByLabel('User ID').fill(value);
    await page.getByRole('button', { name: 'Join' }).click();
    await expect(page.getByText('This is not a valid User ID.')).toBeVisible();
    await expect(page.getByLabel('Room code')).toBeVisible();
  }
  expect(await page.evaluate(() => localStorage.getItem('pocket-shot:userid'))).toBeNull();
});

test('a User ID typed in capitals without hyphens works, and the role it has in the room wins', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const ruiId = await userIdOf(narrator);

  const phone = await (await browser.newContext()).newPage();
  await phone.goto('/');
  await phone.getByText('Player', { exact: true }).click();
  await joinWithId(phone, code, `  ${ruiId.toUpperCase().replace(/-/g, '')} `);
  await expect(phone.locator('.avatars .av.me.gm')).toBeVisible();
  await expect(phone.locator('.keyscreen')).toHaveCount(0);
  expect(await userIdOf(phone)).toBe(ruiId);
  await expect(narrator.locator('.avatars .av')).toHaveCount(1);

  await phone.goto(`/r/${code}`);
  await expect(phone.getByRole('radio', { name: /Narrator/ })).toBeChecked();
  await expect(phone.getByLabel('User ID')).toHaveValue(ruiId);
});

test('Create room uses the device ID, not a typed one', async ({ browser, page }) => {
  const { anaId } = await roomWithAna(browser, page);
  await page.goto('/');
  await page.getByLabel('Your name').fill('Bia');
  await page.getByLabel('User ID').fill('0b1c2d3e-4f50-4617-8899-aabbccddeeff');
  await page.getByText('Narrator', { exact: true }).click();
  await page.getByRole('button', { name: 'Create room' }).click();
  await entered(page);
  expect(await userIdOf(page)).toBe(anaId);
  const rooms = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('pocket-shot:rooms') ?? '{}') as Record<string, { role: string; token?: string }>,
  );
  const narratorEntry = Object.values(rooms).find((r) => r.role === 'gm');
  expect(narratorEntry?.token).toBe(anaId);
});

test('the home field fits a 360 px phone', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 640 } })).newPage();
  await page.goto('/r/ABCD2345');
  await page.getByLabel('User ID').fill('3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const uid = page.getByLabel('User ID');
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
  await page.goto('/');
  const forget = page.getByRole('button', { name: 'Forget this User ID' });
  await expect(page.getByLabel('User ID')).toBeVisible();
  await expect(forget).toHaveCount(0);
  const { code, anaId } = await roomWithAna(browser, page);
  // a room still on an old per-room key goes too
  await page.evaluate(() => {
    const rooms = JSON.parse(localStorage.getItem('pocket-shot:rooms') ?? '{}') as Record<string, object>;
    rooms['WXYZ6789:player'] = { code: 'WXYZ6789', role: 'player', name: 'Bia', token: 'old-room-key', lastAt: 1 };
    localStorage.setItem('pocket-shot:rooms', JSON.stringify(rooms));
  });

  await page.goto('/');
  await expect(page.locator('.recent .go')).toHaveCount(2);
  await forget.click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText(
    'This device forgets your User ID and its Recent rooms. Without the ID written down you cannot get back in. Forget it?',
  );
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByLabel('User ID')).toHaveValue(anaId);
  await expect(page.locator('.recent .go')).toHaveCount(2);

  await forget.click();
  await ask.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByLabel('User ID')).toHaveValue('');
  await expect(page.locator('.recent')).toHaveCount(0);
  await expect(forget).toHaveCount(0);
  await expect(page.getByLabel('Your name')).toHaveValue('Ana');
  expect((await storedKeys(page)).filter((k) => /^(userid|idchange|rooms|gmkeys|sheet:)/.test(k))).toEqual([]);

  await joinWithId(page, code, anaId);
  await entered(page);
  await expect(page.locator('input[data-k=name]')).toHaveValue('Ana');
});

test('forgetting the User ID in Portuguese keeps the language', async ({ browser, page }) => {
  await roomWithAna(browser, page);
  await page.goto('/');
  await page.getByRole('button', { name: 'PT' }).click();
  await page.getByRole('button', { name: 'Esquecer este ID' }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText(
    'Este aparelho esquece seu ID do usuário e as salas recentes. Sem o ID anotado você não consegue voltar. Esquecer?',
  );
  await ask.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByLabel('ID do usuário')).toHaveValue('');
  await page.reload();
  await expect(page.getByLabel('ID do usuário')).toHaveValue('');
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

  const home = await context.newPage();
  await home.goto('/');
  await home.getByRole('button', { name: 'Forget this User ID' }).click();
  await home.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(home.getByLabel('User ID')).toHaveValue('');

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
  expect((await storedKeys(tab)).filter((k) => /^(userid|rooms|gmkeys)/.test(k))).toEqual([]);

  await tab.getByRole('button', { name: 'Menu' }).click();
  await expect(tab.locator('.menu')).toHaveClass(/open/);
  await expect(tab.getByRole('button', { name: 'Change my User ID' })).toHaveCount(0);
});
