import { expect, test, type Browser, type Page } from '@playwright/test';
import {
  closeKeyScreen,
  createRoom,
  entered,
  joinAsPlayer,
  joinButton,
  joinWithId,
  oldStyleMember,
  openCreateStep,
  openJoinStep,
  openReturnStep,
  userIdOf,
} from './helpers.js';

const WRONG_ID = '0b1c2d3e-4f50-4617-8899-aabbccddeeff';

const title = (page: Page) => page.locator('.step-title');
const nameField = (page: Page) => page.getByLabel('Your name');
const codeField = (page: Page) => page.getByLabel('Room code');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const me = (page: Page) => page.locator('.av.me');
const newPage = async (browser: Browser) => (await browser.newContext()).newPage();
const roomOf = async (browser: Browser, narrator = 'Rui') => createRoom(await newPage(browser), narrator);
const savedName = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem('pocket-shot:profile') ?? '{}') as { name?: string }).name);

// ---------- first access ----------

test('a room link asks only my name, and needs it', async ({ browser, page }) => {
  const code = await roomOf(browser);
  await page.goto(`/r/${code}`);
  await expect(title(page)).toHaveText(`Join room ${code}`);
  await expect(nameField(page)).toHaveValue('');
  await expect(page.locator('#code, #uid')).toHaveCount(0);

  await joinButton(page).click();
  await expect(page.locator('.home-toast')).toHaveText('Type your name to continue.');
  await expect(nameField(page)).toBeFocused();
  await expect(title(page)).toHaveText(`Join room ${code}`);

  await nameField(page).fill('Ana');
  await joinButton(page).click();
  await entered(page);
  await expect(me(page)).toHaveAttribute('aria-label', 'Ana (Player, online)');
});

test('the create step asks the name above "Create as"', async ({ page }) => {
  await page.goto('/new');
  await expect(nameField(page)).toHaveValue('');
  await expect(page.locator('#nm, .roles legend')).toHaveCount(2);
  const nameFirst = await page.evaluate(() => {
    const [name, role] = ['#nm', '.roles'].map((s) => document.querySelector(s)?.getBoundingClientRect().top ?? NaN);
    return Number(name) < Number(role);
  });
  expect(nameFirst).toBe(true);
});

// ---------- coming back on the same device ----------

test('the app greets me: the last room is one tap away, the others are below, and ✕ removes them', async ({
  browser,
  page,
}) => {
  const older = await roomOf(browser);
  const last = await roomOf(browser);
  await joinAsPlayer(page, older, 'Ana');
  await joinAsPlayer(page, last, 'Ana');

  await page.goto('/');
  await expect(title(page)).toHaveText('Hello, Ana');
  await expect(page.locator('.recent .go')).toHaveCount(1);
  await expect(page.locator('.recent')).toContainText(older);
  await button(page, `Back to ${last}`).click();
  await entered(page);
  await expect(me(page)).toHaveAttribute('aria-label', 'Ana (Player, online)');
  await expect(page.locator('.codechip')).toContainText(last);

  await page.goto('/');
  await button(page, `Forget ${last}`).click();
  await expect(button(page, `Back to ${older}`)).toBeVisible();
  await expect(page.locator('.recent')).toHaveCount(0);
  await button(page, `Forget ${older}`).click();
  await expect(title(page)).toHaveText('Your name');
  await expect(nameField(page)).toHaveValue('Ana');
});

test('changing my name counts for the next rooms, and only after "Continue"', async ({ browser, page }) => {
  const code = await roomOf(browser);
  await joinAsPlayer(page, code, 'Ana');
  await page.goto('/');
  await button(page, 'Change name').click();
  await expect(nameField(page)).toHaveValue('Ana');
  await expect(page.getByText('Used in the next rooms you join.')).toBeVisible();
  await nameField(page).fill('Ana Maria');
  expect(await savedName(page)).toBe('Ana');
  await button(page, 'Continue').click();
  await expect(title(page)).toHaveText('Hello, Ana Maria');
  expect(await savedName(page)).toBe('Ana Maria');
  await button(page, `Back to ${code}`).click();
  await entered(page);
  await expect(me(page)).toHaveAttribute('aria-label', 'Ana (Player, online)');
});

test('the link of a room where I already play asks no name', async ({ browser, page }) => {
  const code = await roomOf(browser);
  await joinAsPlayer(page, code, 'Ana');
  await page.goto(`/r/${code}`);
  await expect(page.getByText('You play as Ana', { exact: true })).toBeVisible();
  await expect(nameField(page)).toHaveCount(0);
  await joinButton(page).click();
  await entered(page);
  await expect(me(page)).toHaveAttribute('aria-label', 'Ana (Player, online)');
});

// ---------- coming back on another device ----------

test('a new device needs only my User ID and the room code, and takes my name', async ({ browser, page }) => {
  const code = await roomOf(browser);
  const other = await newPage(browser);
  await joinAsPlayer(other, code, 'Ana');

  await page.goto('/');
  const uid = await openReturnStep(page);
  await expect(uid).toHaveValue('');
  await expect(nameField(page)).toHaveCount(0);
  await uid.fill(await userIdOf(other));
  await codeField(page).fill(code);
  await joinButton(page).click();
  await entered(page);
  await expect(page.locator('input[data-k=name]')).toHaveValue('Ana');
  expect(await savedName(page)).toBe('Ana');
  await page.goto('/');
  await expect(title(page)).toHaveText('Hello, Ana');
});

test('a User ID the room does not know leaves no ID and no stand-in name on the device', async ({ browser, page }) => {
  const code = await roomOf(browser);
  await joinWithId(page, code, WRONG_ID);
  await expect(page.getByText('Your character in this room was not found.')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('pocket-shot:userid'))).toBeNull();
  expect((await savedName(page)) ?? '').toBe('');

  // a second try finds the character that the first one made (see .specs/debt/first-access-and-return.md)
  await joinWithId(page, code, WRONG_ID);
  await expect(me(page)).toHaveAttribute('aria-label', 'Player (Player, online)');
  expect((await savedName(page)) ?? '').toBe('');
});

test('forgetting my User ID is offered on the return step, opened from the join step', async ({ browser, page }) => {
  await joinAsPlayer(page, await roomOf(browser), 'Ana');
  await openJoinStep(page);
  await expect(button(page, 'Forget this User ID')).toHaveCount(0);
  await expect(await openReturnStep(page)).toHaveValue(await userIdOf(page));
  await expect(button(page, 'Forget this User ID')).toBeVisible();
});

test('a narrator link does not make a player a narrator', async ({ browser, page }) => {
  const narrator = await newPage(browser);
  const code = await createRoom(narrator, 'Rui');
  const keys = await narrator.evaluate(() => localStorage.getItem('pocket-shot:gmkeys') ?? '{}');
  const other = await newPage(browser);
  await joinAsPlayer(other, code, 'Ana');
  await page.goto(`/r/${code}#gm=${(JSON.parse(keys) as Record<string, string>)[code]}`);
  await (await openReturnStep(page)).fill(await userIdOf(other));
  await joinButton(page).click();
  await entered(page);
  await expect(me(page)).toHaveAttribute('aria-label', 'Ana (Player, online)');
  await expect(narrator.locator('.avatars .av')).toHaveCount(2);
});

// ---------- browser Back and Forward ----------

test('a link on a new phone: the return step has the code, and both Backs return to the link', async ({
  browser,
  page,
}) => {
  const code = await roomOf(browser);
  await page.goto(`/r/${code}`);
  for (const goBack of [() => page.goBack(), () => button(page, 'Back').click()]) {
    await openReturnStep(page);
    await expect(codeField(page)).toHaveValue(code);
    await goBack();
    await expect(title(page)).toHaveText(`Join room ${code}`);
    await expect(page).toHaveURL(`/r/${code}`);
  }
  await button(page, 'Back').click();
  await expect(title(page)).toHaveText('What do you want to do?');
  await button(page, 'Back').click();
  await expect(title(page)).toHaveText('Your name');
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('a link on a new phone, the room, Back: the app is left at once', async ({ browser, page }) => {
  const code = await roomOf(browser);
  await page.goto(`/r/${code}`);
  await nameField(page).fill('Ana');
  await joinButton(page).click();
  await entered(page);
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
  await page.goForward();
  await expect(title(page)).toHaveText(`Join room ${code}`);
});

test('from a link through the return step into the room, no Back seems to do nothing', async ({ browser, page }) => {
  const code = await roomOf(browser);
  const other = await newPage(browser);
  await joinAsPlayer(other, code, 'Ana');
  await page.goto(`/r/${code}`);
  await (await openReturnStep(page)).fill(await userIdOf(other));
  await joinButton(page).click();
  await entered(page);
  await page.goBack();
  await expect(title(page)).toHaveText('Join a room');
  await page.goBack();
  await expect(title(page)).toHaveText('What do you want to do?');
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('"Back to CODE", the room, Back, Back; then "Another room" and Back', async ({ browser, page }) => {
  const code = await roomOf(browser);
  await joinAsPlayer(page, code, 'Ana');
  await page.goto('about:blank');
  await page.goto('/');
  await button(page, `Back to ${code}`).click();
  await entered(page);
  await page.goBack();
  await expect(title(page)).toHaveText('Join a room');
  await page.goBack();
  await expect(title(page)).toHaveText('Hello, Ana');

  await button(page, 'Another room').click();
  await expect(title(page)).toHaveText('What do you want to do?');
  await page.goBack();
  await expect(title(page)).toHaveText('Hello, Ana');
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('a link of another room pasted into an open tab, reloaded on each address', async ({ browser, page }) => {
  const [first, second] = [await roomOf(browser), await roomOf(browser)];
  await joinAsPlayer(page, first, 'Ana');
  await page.goto(`/r/${second}`);
  await expect(title(page)).toHaveText(`Join room ${second}`);
  await page.reload();
  await expect(title(page)).toHaveText(`Join room ${second}`);
  await openReturnStep(page);
  await page.reload();
  await expect(title(page)).toHaveText('I play on another device');
  await button(page, 'Back').click();
  await expect(title(page)).toHaveText(`Join room ${second}`);
  // the room before the link is not entered again by itself
  await page.goBack();
  await expect(title(page)).toHaveText(`Join room ${first}`);
  await page.goBack();
  await expect(title(page)).toHaveText('What do you want to do?');
});

// ---------- keys, escaping and size ----------

test('no User ID or old key gets into an address, the history, the console or a request address', async ({
  browser,
  page,
}) => {
  const seen: string[] = [];
  page.on('console', (m) => seen.push(m.text()));
  page.on('request', (r) => seen.push(r.url()));
  page.on('framenavigated', (f) => seen.push(new URL(f.url()).pathname));
  const note = async () => seen.push(await page.evaluate(() => location.href + JSON.stringify(history.state)));

  const code = await roomOf(browser);
  const maker = await newPage(browser);
  await maker.goto('/');
  const oldKey = await oldStyleMember(maker, code, 'Ana');

  await page.goto(`/r/${code}`);
  // the address of the pasted link itself has the key until the app removes it
  await page.evaluate((key) => (location.hash = `k=${key}`), oldKey);
  await expect(page.getByLabel('User ID')).toHaveValue(oldKey);
  await expect(page).toHaveURL('/return');
  await note();
  await joinButton(page).click();
  await closeKeyScreen(page);
  await note();
  const id = await userIdOf(page);
  for (let i = 0; i < 2; i++) {
    await page.goBack();
    await expect(title(page)).toBeVisible();
    await note();
  }
  await page.goForward();
  await expect(title(page)).toBeVisible();
  await note();
  expect(seen.filter((s) => s.includes(id) || s.includes(oldKey))).toEqual([]);
});

const LONG_NAMES = ['Maria Aparecida dos Santos e Silva Netto', 'W'.repeat(40), '<img src=x onerror=alert(1)>"\'&amp;'];

test('names are shown as typed, and nothing is cut or scrolls sideways on a 360 px phone', async ({ browser }) => {
  test.slow();
  const narrator = await (await browser.newContext({ viewport: { width: 360, height: 640 } })).newPage();
  const rooms = [await createRoom(narrator, 'Rui'), await roomOf(browser)] as const;
  for (const name of LONG_NAMES) {
    const page = await (await browser.newContext({ viewport: { width: 360, height: 640 } })).newPage();
    page.on('dialog', () => {
      throw new Error('a name ran as code');
    });
    await joinAsPlayer(page, rooms[0], name);
    await joinAsPlayer(page, rooms[1], name);
    for (const [lang, hello, playing] of [
      ['PT', 'Olá, ', 'Você joga como '],
      ['EN', 'Hello, ', 'You play as '],
    ] as const) {
      await page.goto('/');
      await button(page, lang).click();
      for (const address of ['/', '/start', '/join', '/new', '/return', `/r/${rooms[1]}`, '/r/ABCD2345']) {
        await page.goto(address);
        await expect(title(page)).toBeVisible();
        if (address === '/') await expect(title(page)).toHaveText(hello + name);
        if (address === `/r/${rooms[1]}`) await expect(page.locator('.playing')).toHaveText(playing + name);
        const wrong = await page.evaluate(() => {
          const sideways = document.documentElement.scrollWidth > innerWidth;
          const cut = [...document.querySelectorAll<HTMLElement>('.home-wrap *:not(input):not(svg *)')].filter(
            (el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0,
          );
          return [...(sideways ? ['page'] : []), ...cut.map((el) => el.className || el.tagName)];
        });
        expect(wrong, `${lang} ${address} ${name}`).toEqual([]);
        await expect(page.locator('.home-wrap img')).toHaveCount(0);
      }
    }
    // the narrator's card of that player
    await narrator.locator('.avatars .av:not(.me)').last().click();
    const card = narrator.locator('.pop');
    await expect(card.locator('b').first()).toHaveText(name);
    expect(await card.evaluate((el) => el.getBoundingClientRect().right <= innerWidth), name).toBe(true);
    await narrator.reload();
    await joinButton(narrator).click();
    await entered(narrator);
  }
});

test('the greeting in Portuguese', async ({ browser, page }) => {
  const code = await roomOf(browser);
  await joinAsPlayer(page, code, 'Ana');
  await page.goto('/');
  await button(page, 'PT').click();
  await expect(title(page)).toHaveText('Olá, Ana');
  for (const text of [`Voltar para ${code}`, 'Outra sala']) await expect(button(page, text)).toBeVisible();
  await button(page, 'Trocar nome').click();
  await expect(page.getByText('Vale para as próximas salas em que você entrar.')).toBeVisible();
});

test('a narrator sees "You narrate as" on the link of their own room', async ({ page }) => {
  await openCreateStep(page, 'Rui');
  await page.getByText('Narrator', { exact: true }).click();
  await button(page, 'Create room').click();
  await entered(page);
  await page.reload();
  await expect(page.getByText('You narrate as Rui', { exact: true })).toBeVisible();
});
