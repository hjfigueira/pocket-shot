import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import {
  closeKeyScreen,
  continueWithName,
  createRoom,
  entered,
  joinAsPlayer,
  joinButton,
  joinWithId,
  oldStyleMember,
  openJoinStep,
  userIdOf,
} from './helpers.js';

const nameOnSheet = (page: Page) => page.locator('input[data-k=name]');

test('a new device types the User ID once; further rooms need only their code; no key screen', async ({ browser }) => {
  const one = await createRoom(await (await browser.newContext()).newPage(), 'Rui');
  const two = await createRoom(await (await browser.newContext()).newPage(), 'Bia');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, one, 'Ana');
  await joinAsPlayer(phone, two, 'Ana');
  const id = await userIdOf(phone);

  const newPhone = await (await browser.newContext()).newPage();
  await joinWithId(newPhone, one, id, 'Aninha');
  await expect(newPhone.locator('.avatars .av.me')).toBeVisible();
  await expect(newPhone.locator('.keyscreen')).toHaveCount(0);
  await expect(nameOnSheet(newPhone)).toHaveValue('Ana');
  expect(await userIdOf(newPhone)).toBe(id);

  await openJoinStep(newPhone);
  await expect(newPhone.locator('.recent li')).toHaveCount(1);
  await expect(newPhone.getByLabel('User ID')).toHaveValue(id);
  await newPhone.getByLabel('Room code').fill(two);
  await joinButton(newPhone).click();
  await entered(newPhone);
  await expect(nameOnSheet(newPhone)).toHaveValue('Ana');
});

test('a wrong User ID does not replace the device ID; "Use my previous ID" goes back', async ({ browser }) => {
  const code = await createRoom(await (await browser.newContext()).newPage(), 'Rui');
  const phone = await (await browser.newContext()).newPage();
  const sockets: WebSocketRoute[] = [];
  await phone.routeWebSocket('**/ws', (ws) => {
    ws.connectToServer();
    sockets.push(ws);
  });
  await joinAsPlayer(phone, code, 'Bruno');
  const brunoId = await userIdOf(phone);

  await joinWithId(phone, code, '0b1c2d3e-4f50-4617-8899-aabbccddeeff');
  await entered(phone);
  await expect(phone.getByText('Your character in this room was not found.')).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Create my character sheet' })).toBeVisible();
  expect(await userIdOf(phone)).toBe(brunoId);

  // a dropped connection rejoins the new character; the device still keeps its own ID (P9)
  const before = sockets.length;
  await sockets.at(-1)?.close();
  await expect.poll(() => sockets.length).toBeGreaterThan(before);
  await expect(phone.locator('.conn')).not.toHaveClass(/show/);
  expect(await userIdOf(phone)).toBe(brunoId);

  await phone.getByRole('button', { name: 'Use my previous ID' }).click();
  await expect(nameOnSheet(phone)).toHaveValue('Bruno');
  await expect(phone.getByText('Your character in this room was not found.')).toHaveCount(0);
  await openJoinStep(phone);
  await expect(phone.getByLabel('User ID')).toHaveValue(brunoId);
});

test('a wrong User ID on a device that has none yet: the notice without "Use my previous ID"; nothing kept', async ({
  browser,
}) => {
  const code = await createRoom(await (await browser.newContext()).newPage(), 'Rui');
  const page = await (await browser.newContext()).newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'PT' }).click();
  await page.getByLabel('Seu nome').fill('Ana');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Entrar numa sala' }).click();
  await page.getByLabel('Código da sala').fill(code);
  await page.getByText('Já tenho um ID de usuário').click();
  await page.getByLabel('ID do usuário').fill('0b1c2d3e-4f50-4617-8899-aabbccddeeff');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByText('Seu personagem nesta sala não foi encontrado.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Criar minha ficha' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Usar meu ID anterior' })).toHaveCount(0);
  await expect(page.locator('.keyscreen')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('pocket-shot:userid'))).toBeNull();
});

test('a room in Recent rooms that no longer knows my character shows the not-found notice', async ({ browser }) => {
  const narrator = await (await browser.newContext()).newPage();
  const code = await createRoom(narrator, 'Rui');
  const phoneContext = await browser.newContext();
  const phone = await phoneContext.newPage();
  await joinAsPlayer(phone, code, 'Ana');
  await phone.close();

  await narrator.getByRole('button', { name: /^Ana \(/ }).click();
  await narrator.getByRole('button', { name: 'Delete character' }).click();
  await narrator.getByRole('button', { name: 'Tap again to confirm' }).click();
  await expect(narrator.locator('.avatars .av')).toHaveCount(1);

  const again = await phoneContext.newPage();
  await openJoinStep(again);
  await again.locator('.recent .go').first().click();
  await entered(again);
  await expect(again.getByText('Your character in this room was not found.')).toBeVisible();
  await expect(again.getByRole('button', { name: 'Create my character sheet' })).toBeVisible();
  await expect(again.getByRole('button', { name: 'Use my previous ID' })).toHaveCount(0);
});

/** Puts a per-room key in this device's Recent rooms the way the previous build saved it, with no device ID. */
async function seedOldEntry(page: Page, code: string, token: string, name: string) {
  await page.evaluate(
    ([c, t, n]) => {
      const rooms = JSON.parse(localStorage.getItem('pocket-shot:rooms') ?? '{}') as Record<string, unknown>;
      rooms[`${c}:player`] = { code: c, role: 'player', name: n, token: t, lastAt: Date.now() };
      localStorage.setItem('pocket-shot:rooms', JSON.stringify(rooms));
    },
    [code, token, name] as const,
  );
}

test('saved per-room keys move one room at a time; the move text shows once', async ({ browser }) => {
  const one = await createRoom(await (await browser.newContext()).newPage(), 'Rui');
  const two = await createRoom(await (await browser.newContext()).newPage(), 'Bia');
  const page = await (await browser.newContext()).newPage();
  await page.goto('/');
  const keyOne = await oldStyleMember(page, one, 'Ana');
  const keyTwo = await oldStyleMember(page, two, 'Ana');
  await seedOldEntry(page, one, keyOne, 'Ana');
  await seedOldEntry(page, two, keyTwo, 'Ana');
  await openJoinStep(page);
  await expect(page.getByLabel('User ID')).toHaveValue('');

  await page.locator(`.recent .go[data-code="${one}"]`).click();
  const screen = page.locator('.keyscreen');
  await expect(
    screen.getByText(
      'Your User ID is now the same in every room. Write it down. The IDs you wrote down for single rooms stop working as each room moves.',
    ),
  ).toBeVisible();
  const deviceId = await userIdOf(page);
  await expect(screen.locator('.ks-id')).toHaveText(deviceId);
  await closeKeyScreen(page);
  await expect(nameOnSheet(page)).toHaveValue('Ana');

  await openJoinStep(page);
  await page.locator(`.recent .go[data-code="${two}"]`).click();
  await expect(page.locator('.avatars .av.me')).toBeVisible();
  await expect(page.locator('.keyscreen')).toHaveCount(0);
  await expect(nameOnSheet(page)).toHaveValue('Ana');
  const entries = await page.evaluate(
    () => JSON.parse(localStorage.getItem('pocket-shot:rooms') ?? '{}') as Record<string, { token?: string }>,
  );
  expect(Object.values(entries).map((e) => e.token)).toEqual([deviceId, deviceId]);

  // a per-room key written down before the move no longer opens that character. Keys of the last build are UUIDs,
  // and a typed UUID always counts as another person (S2-2), so it joins as a new character with the notice;
  // older base64url keys get "This key is no longer valid." (integration tests)
  const other = await (await browser.newContext()).newPage();
  await joinWithId(other, one, keyOne);
  await expect(other.getByText('Your character in this room was not found.')).toBeVisible();
});

test('an old recovery link asks the name, then fills the join step, and Join moves that room to the device ID', async ({
  browser,
}) => {
  const code = await createRoom(await (await browser.newContext()).newPage(), 'Rui');
  const scanner = await (await browser.newContext()).newPage();
  await scanner.goto('/');
  const key = await oldStyleMember(scanner, code, 'Ana');

  await scanner.goto(`/r/${code}#k=${key}`);
  await expect(scanner.getByLabel('Your name')).toBeVisible();
  expect(scanner.url()).not.toContain(key);
  await continueWithName(scanner);
  await expect(scanner.getByLabel('Room code')).toHaveValue(code);
  await expect(scanner.getByLabel('User ID')).toBeVisible();
  await expect(scanner.getByLabel('User ID')).toHaveValue(key);
  expect(new URL(scanner.url()).hash).toBe('');
  await expect(scanner.locator('.keyscreen')).toBeHidden();

  await joinButton(scanner).click();
  await expect(scanner.locator('.keyscreen').getByText(/^Your User ID is now the same in every room\./)).toBeVisible();
  await closeKeyScreen(scanner);
  await expect(nameOnSheet(scanner)).toHaveValue('Ana');

  const again = await (await browser.newContext()).newPage();
  await again.goto(`/r/${code}#k=${key}`);
  await continueWithName(again);
  await joinButton(again).click();
  await expect(again.getByText('This key is no longer valid.')).toBeVisible();
  await expect(again.getByRole('button', { name: 'Join as a new character' })).toHaveCount(0);
});
