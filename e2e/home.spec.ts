import { expect, test, type Browser, type Page } from '@playwright/test';
import {
  closeKeyScreen,
  createButton,
  createRoom,
  entered,
  joinAsPlayer,
  joinButton,
  joinWithId,
  oldStyleMember,
  openCreateBox,
  openIdField,
  openJoinBox,
  userIdOf,
} from './helpers.js';

const OTHER_ID = '0b1c2d3e-4f50-4617-8899-aabbccddeeff';

const box = (page: Page, name: 'Create a room' | 'Join a room') => page.getByRole('button', { name });
const nameField = (page: Page) => page.getByLabel('Your name');
const codeField = (page: Page) => page.getByLabel('Room code');
const linkButton = (page: Page, code: string) => page.getByRole('button', { name: `Join room ${code}` });
const me = (page: Page) => page.locator('.av.me');
const notes = (page: Page) => page.getByRole('textbox', { name: 'Notes' });
const newPage = async (browser: Browser) => (await browser.newContext()).newPage();
const savedName = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem('pocket-shot:profile') ?? '{}') as { name?: string }).name);

/** The home screen as it opens: both boxes closed. */
async function expectHome(page: Page) {
  await expect(box(page, 'Create a room')).toHaveAttribute('aria-expanded', 'false');
  await expect(box(page, 'Join a room')).toHaveAttribute('aria-expanded', 'false');
  await expect(page).toHaveURL('/');
}

/** A room made on another device; returns its narrator's page, its code and its narrator key. */
async function otherRoom(browser: Browser) {
  const narrator = await newPage(browser);
  const code = await createRoom(narrator, 'Rui');
  const keys = await narrator.evaluate(
    () => JSON.parse(localStorage.getItem('pocket-shot:gmkeys') ?? '{}') as Record<string, string>,
  );
  return { narrator, code, gmKey: keys[code] ?? '' };
}

async function leaveRoom(page: Page) {
  await page.getByRole('button', { name: 'Leave room', exact: true }).click();
}

test('the first join goes in order: entering, my User ID, then the loaded room', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  // the server's answer waits until the test lets it through
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.routeWebSocket('**/ws', (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => void held.then(() => ws.send(m)));
  });
  await openJoinBox(page, 'Ana');
  await codeField(page).fill(code);
  await joinButton(page).click();
  await expect(page.getByText(`Entering room ${code}…`)).toBeVisible();
  await expect(page.locator('.topbar, .track, .keyscreen')).toHaveCount(0);
  await expect(page.getByText('This is taking a while.')).toBeVisible();

  answer();
  const screen = page.locator('.keyscreen');
  await expect(screen).toBeVisible();
  await expect(page.locator('.entering')).toHaveCount(0);
  await screen.getByRole('button', { name: 'Go to the room' }).click();
  await expect(screen).toHaveCount(0);
  await expect(page.locator('input[data-k=name]')).toHaveValue('Ana');
});

test('while the server does not answer, I can leave, or go on with the sheet saved on this phone', async ({
  browser,
  page,
}) => {
  const { code } = await otherRoom(browser);
  await joinAsPlayer(page, code, 'Ana');
  await notes(page).fill('Owes Rui a favour');
  await leaveRoom(page);
  await page.routeWebSocket('**/ws', () => {});

  await openJoinBox(page, 'Ana');
  await codeField(page).fill('WXYZ6789');
  await joinButton(page).click();
  await expect(page.getByText('Entering room WXYZ6789…')).toBeVisible();
  await page.getByRole('button', { name: 'Leave room' }).click();
  await expectHome(page);

  await page.goto('/');
  await box(page, 'Join a room').click();
  await page.locator('.recent .go').click();
  await expect(notes(page)).toHaveValue('Owes Rui a favour');
});

test('the app QR opens full screen and closes with Escape', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Show app QR' }).click();
  const overlay = page.getByRole('dialog', { name: 'Pocket Shot QR code' });
  await expect(overlay).toBeVisible();
  await expect(overlay.locator('svg.qr')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(overlay).toBeHidden();
});

test('switching the language translates the home screen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'PT', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Criar uma sala' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Entrar numa sala' })).toBeVisible();
});

test('the first screen: an empty name, a new User ID in one closed line, two closed boxes', async ({ page }) => {
  await page.goto('/');
  await expectHome(page);
  await expect(nameField(page)).toHaveValue('');
  const id = await userIdOf(page);
  await expect(page.getByRole('button', { name: `User ID ${id.slice(0, 8)}…` })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(page.locator('.home-wrap')).not.toContainText(id);
  await expect(page.locator('.home-wrap input')).toHaveCount(1);
  // the ID belongs to the device from now on
  await page.reload();
  expect(await userIdOf(page)).toBe(id);
});

test('one box at a time; a second tap closes it', async ({ page }) => {
  await openJoinBox(page, 'Ana');
  await expect(codeField(page)).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByText('Recent rooms')).toHaveCount(0);

  await box(page, 'Create a room').click();
  await expect(box(page, 'Create a room')).toHaveAttribute('aria-expanded', 'true');
  await expect(box(page, 'Join a room')).toHaveAttribute('aria-expanded', 'false');
  await expect(codeField(page)).toHaveCount(0);
  await expect(page.getByRole('radiogroup', { name: 'Create as' }).getByRole('radio')).toHaveCount(2);
  await expect(page.getByRole('radio', { name: 'Narrator' })).toBeChecked();
  await expect(page.locator('.role small')).toHaveText([
    'Sees every player’s sheet.',
    'Sees and edits only their own sheet.',
  ]);

  await box(page, 'Create a room').click();
  await expectHome(page);
  await expect(page.getByRole('radio')).toHaveCount(0);
});

test('the "?" beside the User ID explains it, and the next tap closes it', async ({ page }) => {
  await page.goto('/');
  const help = page.getByRole('button', { name: 'What is this?' });
  const tip = page.getByRole('tooltip');
  await expect(tip).toBeHidden();
  await help.tap();
  await expect(tip).toContainText('This ID opens all your rooms.');
  await page.getByRole('heading', { level: 1 }).tap();
  await expect(tip).toBeHidden();
  await help.tap();
  await expect(tip).toBeVisible();
  await help.tap();
  await expect(tip).toBeHidden();
  // it does not open the User ID line
  await expect(page.locator('#uid')).toHaveCount(0);
});

test('the boxes in Portuguese', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'PT', exact: true }).click();
  await page.getByRole('button', { name: 'Criar uma sala' }).click();
  await expect(page.getByRole('radiogroup', { name: 'Criar como' })).toHaveText(
    'NarradorVê as fichas de todos os jogadores.JogadorVê e edita só a própria ficha.',
  );
  await page.getByRole('button', { name: 'Criar sala', exact: true }).click();
  await expect(page.locator('.home-toast')).toHaveText('Escreva seu nome para continuar.');
  await page.getByRole('button', { name: 'Entrar numa sala' }).click();
  await expect(page.getByLabel('Código da sala')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
});

// ---------- what I typed ----------

test('a half-typed name survives a language change but is not saved; Join saves it', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  await page.goto(`/r/${code}`);
  await linkButton(page, code).click();
  await expect(page.locator('.home-toast')).toHaveText('Type your name to continue.');
  await expect(nameField(page)).toBeFocused();

  await nameField(page).fill('An');
  await page.getByRole('button', { name: 'PT', exact: true }).click();
  await expect(page.getByLabel('Seu nome')).toHaveValue('An');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await page.reload();
  await expect(nameField(page)).toHaveValue('');

  await nameField(page).fill('Ana');
  await nameField(page).press('Enter');
  await entered(page);
  await expect(me(page)).toHaveAttribute('aria-label', 'Ana (Player, online)');
  expect(await savedName(page)).toBe('Ana');
});

test('what I typed is kept between boxes and languages and stays out of the address; a reload forgets it', async ({
  page,
}) => {
  await openJoinBox(page, 'Bia');
  const ownId = await userIdOf(page);
  await codeField(page).fill('wxyz6789');
  await (await openIdField(page)).fill(OTHER_ID);
  await box(page, 'Create a room').click();
  await box(page, 'Join a room').click();
  await page.getByRole('button', { name: 'PT', exact: true }).click();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(codeField(page)).toHaveValue('WXYZ6789');
  await expect(page.getByLabel('User ID')).toHaveValue(OTHER_ID);
  await expect(page).toHaveURL('/');
  expect(await page.evaluate(() => history.state as unknown)).toBeNull();

  await page.reload();
  await expect(await openIdField(page)).toHaveValue(ownId);
  await box(page, 'Join a room').click();
  await expect(codeField(page)).toHaveValue('');
});

test('the stand-in name is never saved', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  await joinWithId(page, code, OTHER_ID);
  await expect(page.getByText('Your character in this room was not found.')).toBeVisible();
  expect((await savedName(page)) ?? '').toBe('');
  await joinWithId(page, code, OTHER_ID);
  await expect(me(page)).toHaveAttribute('aria-label', 'Player (Player, online)');
  expect((await savedName(page)) ?? '').toBe('');
});

test('the home screen works when the browser stores nothing', async ({ browser, page }) => {
  const { narrator, code } = await otherRoom(browser);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await openJoinBox(page, 'Ana');
  const id = await (await openIdField(page)).inputValue();
  await codeField(page).fill(code);
  await joinButton(page).click();
  await entered(page);
  await leaveRoom(page);
  await expectHome(page);
  await expect(nameField(page)).toHaveValue('Ana');
  // the same ID until the page closes, so the same character
  await expect(await openIdField(page)).toHaveValue(id);
  await box(page, 'Join a room').click();
  await codeField(page).fill(code);
  await joinButton(page).click();
  await entered(page);
  await expect(narrator.locator('.avatars .av')).toHaveCount(2);
});

test('creating a room, and joining one by its code, need a name', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  let created = 0;
  page.on('request', (r) => (created += r.url().endsWith('/api/rooms') ? 1 : 0));
  await page.goto('/');
  for (const name of ['', '   ']) {
    await nameField(page).fill(name);
    for (const open of ['Create a room', 'Join a room'] as const) {
      await box(page, open).click();
      if (open === 'Join a room') await codeField(page).fill(code);
      await (open === 'Join a room' ? joinButton(page) : createButton(page)).click();
      await expect(page.locator('.home-toast')).toHaveText('Type your name to continue.');
      await expect(nameField(page)).toBeFocused();
      await expect(page).toHaveURL('/');
    }
  }
  expect(created).toBe(0);
  // the pop-up goes away by itself
  await expect(page.locator('.home-toast')).toHaveCSS('opacity', '0', { timeout: 5000 });
});

test('joining needs a full room code', async ({ page }) => {
  await openJoinBox(page, 'Ana');
  for (const code of ['', 'ABCD234']) {
    await codeField(page).fill(code);
    await joinButton(page).click();
    await expect(page.locator('.home-toast')).toHaveText('The code has 8 characters (or 6 for older rooms).');
    await expect(codeField(page)).toBeFocused();
  }
  await expect(page).toHaveURL('/');
});

test('Enter in the name, User ID and room code fields joins', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  for (const label of ['Your name', 'User ID', 'Room code']) {
    await openJoinBox(page, 'Ana');
    await openIdField(page);
    await codeField(page).fill(code);
    await page.getByLabel(label).press('Enter');
    await entered(page);
  }
});

// ---------- recent rooms ----------

test('recent rooms: newest first, one tap each, whatever the form says and without a name; ✕ removes one', async ({
  browser,
  page,
}) => {
  const [older, newer] = [(await otherRoom(browser)).code, (await otherRoom(browser)).code];
  await joinAsPlayer(page, older, 'Ana');
  await joinAsPlayer(page, newer, 'Ana');
  const recent = page.locator('.recent');
  await openJoinBox(page);
  await expect(recent.locator('.go')).toHaveText([`${newer}Ana · player`, `${older}Ana · player`]);
  await expect(recent).not.toContainText(await userIdOf(page));

  await nameField(page).fill('');
  await codeField(page).fill('WXYZ6789');
  await (await openIdField(page)).fill(OTHER_ID);
  await recent.locator('.go').last().click();
  await entered(page);
  await expect(page.locator('.codechip')).toContainText(older);
  await expect(me(page)).toHaveAttribute('aria-label', 'Ana (Player, online)');

  await page.goBack();
  await box(page, 'Join a room').click();
  await page.getByRole('button', { name: `Forget ${older}` }).click();
  await expect(recent.locator('.go')).toHaveText([`${newer}Ana · player`]);
  await page.getByRole('button', { name: `Forget ${newer}` }).click();
  await expect(recent).toHaveCount(0);
  await expect(codeField(page)).toBeVisible();
});

test('a new name counts for the next rooms; my character keeps its own', async ({ browser, page }) => {
  const [first, second] = [(await otherRoom(browser)).code, (await otherRoom(browser)).code];
  await joinAsPlayer(page, first, 'Ana');
  await joinAsPlayer(page, second, 'Ana Maria');
  await expect(me(page)).toHaveAttribute('aria-label', 'Ana Maria (Player, online)');
  await joinAsPlayer(page, first, 'Ana Maria');
  await expect(me(page)).toHaveAttribute('aria-label', 'Ana (Player, online)');
  expect(await savedName(page)).toBe('Ana Maria');
});

test('the link of a room where I already play needs no name', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  await joinAsPlayer(page, code, 'Ana');
  await page.goto(`/r/${code}`);
  await nameField(page).fill('');
  await linkButton(page, code).click();
  await entered(page);
  await expect(me(page)).toHaveAttribute('aria-label', 'Ana (Player, online)');
});

// ---------- links ----------

test('a room link does not enter by itself; neither does a reload in the room', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  await page.goto(`/r/${code}`);
  await nameField(page).fill('Ana');
  await expect(box(page, 'Join a room')).toHaveCount(0);
  await linkButton(page, code).click();
  await entered(page);
  await page.reload();
  await expect(linkButton(page, code)).toBeVisible();
  await page.getByRole('button', { name: 'Other options' }).click();
  await expectHome(page);
});

test('old step addresses show the home screen', async ({ page }) => {
  for (const address of ['/start', '/join', '/new', '/return', '/unknown']) {
    await page.goto(address);
    await expectHome(page);
  }
});

test('a narrator link makes a narrator, but not of someone who is a player there', async ({ browser, page }) => {
  const { narrator, code, gmKey } = await otherRoom(browser);
  await page.goto(`/r/${code}#gm=${gmKey}`);
  await expect(page).toHaveURL(`/r/${code}`);
  await nameField(page).fill('Caio');
  await linkButton(page, code).click();
  await entered(page);
  await expect(me(page)).toHaveAttribute('aria-label', 'Caio (Narrator, online)');

  const player = await newPage(browser);
  await joinAsPlayer(player, code, 'Ana');
  const other = await newPage(browser);
  await other.goto(`/r/${code}#gm=${gmKey}`);
  await (await openIdField(other)).fill(await userIdOf(player));
  await linkButton(other, code).click();
  await expect(me(other)).toHaveAttribute('aria-label', 'Ana (Player, online)');
  await expect(narrator.locator('.avatars .av')).toHaveCount(3);
});

for (const inRoom of [false, true])
  test(`links pasted into a tab ${inRoom ? 'inside the room' : 'on the link screen'} leave no key behind`, async ({
    browser,
    page,
  }) => {
    const { code, gmKey } = await otherRoom(browser);
    await page.goto('/');
    const oldKey = await oldStyleMember(page, code, 'Old');
    await page.goto(`/r/${code}`);
    if (inRoom) {
      await nameField(page).fill('Ana');
      await linkButton(page, code).click();
      await entered(page);
    }
    for (const link of [`gm=${gmKey}`, `k=${oldKey}`]) {
      // only the part after # is new, so the page does not load again
      await page.goto(`/r/${code}#${link}`);
      await expect(linkButton(page, code)).toBeVisible();
      await expect(page).toHaveURL(`/r/${code}`);
    }
    await expect(page.getByLabel('User ID')).toHaveValue(oldKey);
    // no Back or Forward brings a key back to the address bar
    await page.evaluate(() => {
      const seen: string[] = [];
      Object.assign(window, { seen });
      addEventListener('popstate', () => seen.push(location.hash), { capture: true });
    });
    await page.goBack();
    await expect(linkButton(page, code)).toBeVisible();
    await page.goForward();
    await expect(linkButton(page, code)).toBeVisible();
    const seen = await page.evaluate(() => (window as unknown as { seen?: string[] }).seen ?? []);
    expect(seen.join('')).toBe('');
    expect(new URL(page.url()).hash).toBe('');
  });

test('no User ID or old key gets into an address, the history, the console or a request address', async ({
  browser,
  page,
}) => {
  const seen: string[] = [];
  page.on('console', (m) => seen.push(m.text()));
  page.on('request', (r) => seen.push(r.url()));
  page.on('framenavigated', (f) => seen.push(new URL(f.url()).pathname));
  const note = async () => seen.push(await page.evaluate(() => location.href + JSON.stringify(history.state)));

  const { code } = await otherRoom(browser);
  const maker = await newPage(browser);
  await maker.goto('/');
  const oldKey = await oldStyleMember(maker, code, 'Ana');

  await page.goto(`/r/${code}`);
  // the address of the pasted link itself has the key until the app removes it
  await page.evaluate((key) => (location.hash = `k=${key}`), oldKey);
  await expect(page.getByLabel('User ID')).toHaveValue(oldKey);
  await note();
  await linkButton(page, code).click();
  await closeKeyScreen(page);
  await note();
  const id = await userIdOf(page);
  await page.goBack();
  await expectHome(page);
  await note();
  await page.goForward();
  await expect(linkButton(page, code)).toBeVisible();
  await note();
  expect(seen.filter((s) => s.includes(id) || s.includes(oldKey))).toEqual([]);
});

test('the link of another room pasted into a tab: a reload stays on it, Back does not enter the first room', async ({
  browser,
  page,
}) => {
  const [first, second] = [(await otherRoom(browser)).code, (await otherRoom(browser)).code];
  await joinAsPlayer(page, first, 'Ana');
  await page.goto(`/r/${second}`);
  await page.reload();
  await expect(linkButton(page, second)).toBeVisible();
  await page.goBack();
  await expect(linkButton(page, first)).toBeVisible();
  await page.goBack();
  await expectHome(page);
});

test('a link, the room, Back: the home screen; one more Back leaves the app', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  await page.goto('about:blank');
  await page.goto(`/r/${code}`);
  await nameField(page).fill('Ana');
  await linkButton(page, code).click();
  await entered(page);
  await page.goBack();
  await expectHome(page);
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

// ---------- leaving a room ----------

test('browser Back in a room shows the home screen; Forward does not enter the room again', async ({
  browser,
  page,
}) => {
  const { code } = await otherRoom(browser);
  await page.goto('about:blank');
  await joinAsPlayer(page, code, 'Ana');
  await page.goBack();
  await expectHome(page);
  await page.goForward();
  await expect(linkButton(page, code)).toBeVisible();
  await page.goBack();
  await expectHome(page);
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('"Leave room" shows the home screen without a notice, also after a double tap', async ({ page }) => {
  await page.goto('about:blank');
  const code = await createRoom(page, 'Rui');
  await page.getByRole('button', { name: 'Leave room' }).evaluate((leave: HTMLButtonElement) => {
    leave.click();
    leave.click();
  });
  await expectHome(page);
  await expect(page.locator('.notice')).toHaveCount(0);
  await box(page, 'Join a room').click();
  await expect(page.locator('.recent .go')).toHaveText([`${code}Rui · narrator`]);
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('a notice shows after the narrator removed me, and is gone when the screen opens again', async ({
  browser,
  page,
}) => {
  const { narrator, code } = await otherRoom(browser);
  await joinAsPlayer(page, code, 'Ana');
  await narrator.getByRole('button', { name: /^Ana \(/ }).click();
  await narrator.getByRole('button', { name: 'Delete character' }).click();
  await narrator.getByRole('button', { name: 'Tap again to confirm' }).click();
  await expectHome(page);
  await expect(page.locator('.notice')).toHaveText('The narrator removed you from the room.');
  await page.goForward();
  await expect(linkButton(page, code)).toBeVisible();
  await expect(page.locator('.notice')).toHaveCount(0);
});

test('an open question or the app QR closes without an answer when I go back', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  await joinAsPlayer(page, code, 'Ana');
  const id = await userIdOf(page);
  const question = page.getByRole('alertdialog');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Change my User ID' }).click();
  await expect(question).toBeVisible();
  await page.goBack();
  await expectHome(page);
  await expect(question).toHaveCount(0);

  await page.goForward();
  await openIdField(page);
  await page.getByRole('button', { name: 'Forget this User ID' }).click();
  await expect(question).toBeVisible();
  await page.goBack();
  await expectHome(page);
  await expect(question).toHaveCount(0);
  expect(await userIdOf(page)).toBe(id);

  await page.getByRole('button', { name: 'Show app QR' }).click();
  await expect(page.locator('.overlay')).toBeVisible();
  await page.goForward();
  await expect(linkButton(page, code)).toBeVisible();
  await expect(page.locator('.overlay')).toHaveCount(0);
});

test('nothing has the focus when the app opens; after a room the screen is at its top with the title focused', async ({
  browser,
}) => {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 300 } })).newPage();
  await page.goto('/');
  await expectHome(page);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await openCreateBox(page, 'Rui');
  await createButton(page).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await createButton(page).click();
  await entered(page);
  await page.goBack();
  await expectHome(page);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.getByRole('heading', { name: 'Pocket Shot' })).toBeFocused();
});

test('a room that opened in the role my User ID has there adds no history entry', async ({ browser, page }) => {
  const { narrator, code } = await otherRoom(browser);
  await joinWithId(page, code, await userIdOf(narrator));
  await expect(page.locator('.av.me.gm')).toBeVisible();
  await page.goBack();
  await expectHome(page);
  await expect(nameField(page)).toHaveValue('Rui');
});

test('browser Back takes only this tab out of the room', async ({ browser }) => {
  const { narrator, code } = await otherRoom(browser);
  const phone = await browser.newContext();
  const first = await phone.newPage();
  await joinAsPlayer(first, code, 'Ana');
  const second = await phone.newPage();
  await joinAsPlayer(second, code, 'Ana');
  await narrator.getByRole('button', { name: /^Ana \(/ }).click();
  await expect(narrator.locator('.minfo')).toContainText('Online: 2 connections');
  await first.goBack();
  await expectHome(first);
  await expect(narrator.locator('.minfo')).toContainText('Online: 1 connection');
  await expect(me(second)).toBeVisible();
});

for (const how of ['browser Back', '"Leave room"'])
  test(`a sheet change made right before ${how} is kept`, async ({ browser, page }) => {
    const { narrator, code } = await otherRoom(browser);
    await joinAsPlayer(page, code, 'Ana');
    // in one go, so well within the 250 ms the change waits before it is sent
    await notes(page).evaluate((field: HTMLTextAreaElement, leave) => {
      field.value = 'Owes Rui a favour';
      field.dispatchEvent(new Event('input', { bubbles: true }));
      if (leave === 'browser Back') {
        history.back();
        return;
      }
      document.querySelector<HTMLButtonElement>('.topbar #exit')?.click();
    }, how);
    await expectHome(page);
    await expect(notes(narrator)).toHaveValue('Owes Rui a favour');
  });

test('an untouched User ID follows a change made in another tab', async ({ browser }) => {
  const { narrator, code } = await otherRoom(browser);
  const phone = await browser.newContext();
  const room = await phone.newPage();
  await joinAsPlayer(room, code, 'Ana');
  const oldId = await userIdOf(room);
  const home = await phone.newPage();
  await openJoinBox(home);

  await room.getByRole('button', { name: 'Menu' }).click();
  await room.getByRole('button', { name: 'Change my User ID' }).click();
  await room.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(room.locator('.keyscreen')).toBeVisible();
  expect(await userIdOf(room)).not.toBe(oldId);

  await codeField(home).fill(code);
  await joinButton(home).click();
  await entered(home);
  await expect(home.locator('input[data-k=name]')).toHaveValue('Ana');
  await expect(narrator.locator('.avatars .av')).toHaveCount(2);
});

// ---------- creating ----------

for (const role of ['Narrator', 'Player'] as const)
  test(`creating a room as ${role}`, async ({ page }) => {
    await openCreateBox(page, 'Bia');
    await page.locator('.role').getByText(role, { exact: true }).click();
    await createButton(page).click();
    await entered(page);
    await expect(me(page)).toHaveAttribute('aria-label', `Bia (${role}, online)`);
    await expect(page.locator('.avatars .av')).toHaveCount(1);
  });

test('a player who created the room invites its narrator, until one joins', async ({ browser, page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      value: (data: { url: string }) => {
        Object.assign(window, { shared: data.url });
        return Promise.resolve();
      },
    });
  });
  await openCreateBox(page, 'Bia');
  await page.locator('.role').getByText('Player', { exact: true }).click();
  await createButton(page).click();
  await entered(page);
  const invite = page.getByRole('button', { name: 'Invite the narrator' });
  const menu = page.getByRole('button', { name: 'Menu' });
  await menu.click();
  await invite.click();
  const link = await page.evaluate(() => (window as unknown as { shared: string }).shared);

  // another player does not have it
  const ana = await newPage(browser);
  await joinAsPlayer(ana, new URL(link).pathname.slice(3), 'Ana');
  await ana.getByRole('button', { name: 'Menu' }).click();
  await expect(ana.locator('.menu.open')).toBeVisible();
  await expect(ana.getByRole('button', { name: 'Invite the narrator' })).toHaveCount(0);

  const rui = await newPage(browser);
  await rui.goto(link);
  await nameField(rui).fill('Rui');
  await rui.getByRole('button', { name: /^Join room/ }).click();
  await entered(rui);
  await expect(me(rui)).toHaveAttribute('aria-label', 'Rui (Narrator, online)');
  await expect(page.locator('.avatars .av.gm')).toHaveCount(1);
  await menu.click();
  await expect(page.locator('.menu.open')).toBeVisible();
  await expect(invite).toHaveCount(0);
});

test('"Create room" refuses a User ID that is not the device ID', async ({ page }) => {
  let created = 0;
  page.on('request', (r) => (created += r.url().endsWith('/api/rooms') ? 1 : 0));
  await openCreateBox(page, 'Bia');
  const ownId = await userIdOf(page);
  for (const [value, message] of [
    [OTHER_ID, 'To use another ID, first join one of its rooms.'],
    ['bia', 'This is not a valid User ID.'],
  ] as const) {
    await (await openIdField(page)).fill(value);
    // also with the line closed: it opens to show the field
    await page.locator('#idline').click();
    await createButton(page).click();
    await expect(page.locator('.home-toast')).toHaveText(message);
    await expect(page.getByLabel('User ID')).toBeFocused();
    await expect(page.getByLabel('User ID')).toHaveValue(value);
  }
  expect(created).toBe(0);
  expect(await userIdOf(page)).toBe(ownId);
});

/** Holds back the answers to "Create room" until `answer` is called; `asked` counts the requests. */
async function holdCreate(page: Page) {
  const held: { asked: number; answer: (status: number) => void } = { asked: 0, answer: () => undefined };
  const status = new Promise<number>((resolve) => (held.answer = resolve));
  await page.route('**/api/rooms', async (route) => {
    held.asked += 1;
    const json = { code: 'WXYZ6789', gmKey: 'key' };
    // fails when the page has dropped the request, which is what leaving the home screen does
    await route.fulfill({ status: await status, json }).catch(() => undefined);
  });
  return held;
}

test('"Create room" cannot be pressed twice, also after a language change; an error allows another try', async ({
  page,
}) => {
  await openCreateBox(page, 'Bia');
  const held = await holdCreate(page);
  await createButton(page).click();
  await expect(createButton(page)).toBeDisabled();
  await page.getByRole('button', { name: 'PT', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Criar sala', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  held.answer(500);
  await expect(page.getByRole('alert')).toHaveText('Could not create a room right now.');
  expect(held.asked).toBe(1);

  await page.unroute('**/api/rooms');
  await createButton(page).click();
  await entered(page);
});

for (const status of [200, 500])
  test(`an answer ${status} to "Create room" after I closed the box is dropped`, async ({ page }) => {
    await openCreateBox(page, 'Bia');
    const held = await holdCreate(page);
    await createButton(page).click();
    await expect.poll(() => held.asked).toBe(1);
    await box(page, 'Join a room').click();
    held.answer(status);
    await page.unrouteAll({ behavior: 'wait' });
    await expect(codeField(page)).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page).toHaveURL('/');
    expect(await page.evaluate(() => localStorage.getItem('pocket-shot:gmkeys'))).toBeNull();
  });

// ---------- size ----------

const LONG_NAMES = ['Maria Aparecida dos Santos e Silva Netto', 'W'.repeat(40), '<img src=x onerror=alert(1)>"\'&amp;'];

test('names are shown as typed, and nothing is cut or scrolls sideways on a 360 px phone', async ({ browser }) => {
  test.slow();
  const narrator = await (await browser.newContext({ viewport: { width: 360, height: 640 } })).newPage();
  const code = await createRoom(narrator, 'Rui');
  for (const name of LONG_NAMES) {
    const page = await (await browser.newContext({ viewport: { width: 360, height: 640 } })).newPage();
    page.on('dialog', () => {
      throw new Error('a name ran as code');
    });
    await joinAsPlayer(page, code, name);
    for (const [lang, create, join] of [
      ['PT', 'Criar uma sala', 'Entrar numa sala'],
      ['EN', 'Create a room', 'Join a room'],
    ] as const) {
      for (const open of [undefined, create, join, 'link']) {
        await page.goto(open === 'link' ? `/r/${code}` : '/');
        await page.getByRole('button', { name: lang, exact: true }).click();
        await page.locator('#idline').click();
        if (open && open !== 'link') await page.getByRole('button', { name: open }).click();
        await expect(page.locator('#nm')).toHaveValue(name);
        if (open === join) await expect(page.locator('.recent .go')).toContainText(name);
        const wrong = await page.evaluate(() => {
          const sideways = document.documentElement.scrollWidth > innerWidth;
          const cut = [...document.querySelectorAll<HTMLElement>('.home-wrap *:not(input):not(svg *)')].filter(
            (el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0,
          );
          const small = [...document.querySelectorAll<HTMLElement>('.home-box, .primary, .link, .id-line, .go')].filter(
            (el) => el.offsetHeight < 44,
          );
          return [...(sideways ? ['page'] : []), ...[...cut, ...small].map((el) => el.className || el.tagName)];
        });
        expect(wrong, `${lang} ${open} ${name}`).toEqual([]);
        await expect(page.locator('.home-wrap img')).toHaveCount(0);
      }
    }
    // the narrator's card of that player
    await narrator.locator('.avatars .av:not(.me)').last().click();
    const card = narrator.locator('.pop');
    await expect(card.locator('b').first()).toHaveText(name);
    expect(await card.evaluate((el) => el.getBoundingClientRect().right <= innerWidth), name).toBe(true);
    await narrator.reload();
    await linkButton(narrator, code).click();
    await entered(narrator);
  }
});

test('the page title and description follow the language', async ({ page }) => {
  await page.goto('/');
  const description = page.locator('meta[name="description"]');
  await expect(page).toHaveTitle('Pocket Shot: character sheet, dice and rooms for One Page RPG');
  await expect(description).toHaveAttribute('content', /^Character sheet/);
  await page.locator('[data-lang="pt"]').click();
  await expect(page).toHaveTitle('Pocket Shot: ficha, dados e salas para One Page RPG');
  await expect(description).toHaveAttribute('content', /^Ficha de personagem/);
});
