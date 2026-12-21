import { expect, test, type Browser, type Page } from '@playwright/test';
import {
  continueWithName,
  createButton,
  createRoom,
  entered,
  joinAsPlayer,
  joinButton,
  joinWithId,
  oldStyleMember,
  openCreateStep,
  openJoinStep,
  openUserId,
  userIdOf,
} from './helpers.js';

const TITLES = {
  name: 'Your name',
  choice: 'What do you want to do?',
  join: 'Join a room',
  create: 'Create a room',
};
type Step = keyof typeof TITLES;

const title = (page: Page) => page.locator('.step-title');
const expectStep = (page: Page, step: Step) => expect(title(page)).toHaveText(TITLES[step]);
const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true });
const roomCode = (page: Page) => page.getByLabel('Room code');
const role = (page: Page, name: 'Narrator' | 'Player') => page.getByRole('radio', { name: new RegExp(`^${name}`) });
const notes = (page: Page) => page.getByRole('textbox', { name: 'Notes' });
const newPage = async (browser: Browser) => (await browser.newContext()).newPage();

/** Makes this a device that already has a name saved. */
async function knowName(page: Page, name = 'Ana') {
  await page.goto('/');
  await page.getByLabel('Your name').fill(name);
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
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Leave room', exact: true }).click();
}

// ---------- the steps ----------

test('walking the steps: each asks only what it needs', async ({ page }) => {
  await page.goto('/');
  await expectStep(page, 'name');
  await expect(page.getByLabel('Your name')).toHaveValue('');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.locator('#code, #uid, #join, #create, .back')).toHaveCount(0);

  await page.getByLabel('Your name').fill('Ana');
  await page.keyboard.press('Enter');
  await expectStep(page, 'choice');
  await expect(page.locator('.choice')).toHaveText([
    'Join a room With a room code, or back to a room you played',
    'Create a room Start a new game and invite others',
  ]);

  await page.locator('.choice').first().click();
  await expectStep(page, 'join');
  await expect(page.getByText('Your name: Ana')).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByLabel('User ID')).toBeHidden();
  await expect(page.getByText('Recent rooms')).toHaveCount(0);
  await expect(createButton(page)).toHaveCount(0);

  await back(page).click();
  await page.locator('.choice').last().click();
  await expectStep(page, 'create');
  await expect(page.getByText('Your name: Ana')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Create as' }).getByRole('radio')).toHaveCount(2);
  await expect(page.locator('#code, #uid, .recent')).toHaveCount(0);
  await expect(role(page, 'Player')).toBeChecked();
  await page.getByText('Narrator', { exact: true }).click();

  // the app opens on the name step again, and the role chosen last is still chosen
  await page.goto('/');
  await expect(page.getByLabel('Your name')).toHaveValue('Ana');
  await openCreateStep(page);
  await expect(role(page, 'Narrator')).toBeChecked();
});

test('a name is needed to continue', async ({ page }) => {
  await page.goto('/');
  for (const name of ['', '   ']) {
    await page.getByLabel('Your name').fill(name);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert')).toHaveText('Type your name to continue.');
    await expect(page.getByLabel('Your name')).toBeFocused();
    await expectStep(page, 'name');
  }
  // the pop-up goes away by itself
  await expect(page.locator('.home-toast')).toHaveCSS('opacity', '0', { timeout: 5000 });
});

test('creating a room as a player', async ({ page }) => {
  await openCreateStep(page, 'Bia');
  await createButton(page).click();
  await entered(page);
  await expect(page.locator('.av.me')).toHaveAttribute('aria-label', 'Bia (Player, online)');
});

test('the steps in Portuguese', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'PT' }).click();
  await expect(title(page)).toHaveText('Seu nome');
  await page.getByLabel('Seu nome').fill('Ana');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(title(page)).toHaveText('O que você quer fazer?');
  await expect(page.locator('.choice')).toHaveText([
    'Entrar numa sala Com o código da sala, ou de volta a uma sala onde já jogou',
    'Criar uma sala Comece um jogo novo e convide os outros',
  ]);
  await page.locator('.choice').first().click();
  await expect(title(page)).toHaveText('Entrar numa sala');
  await expect(page.getByText('Seu nome: Ana')).toBeVisible();
  await expect(page.getByLabel('Código da sala')).toBeVisible();
  await expect(page.getByText('Já tenho um ID de usuário')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Voltar' }).click();
  await page.locator('.choice').last().click();
  await expect(title(page)).toHaveText('Criar uma sala');
  await expect(page.getByRole('group', { name: 'Criar como' })).toContainText(/Narrador.*Jogador/s);
  await expect(page.getByRole('button', { name: 'Criar sala', exact: true })).toBeVisible();
});

test('Recent rooms: above the room code, no User ID; a tap enters whatever the form says; ✕ stays on the step', async ({
  browser,
  page,
}) => {
  const { code } = await otherRoom(browser);
  await joinAsPlayer(page, code, 'Ana');
  const id = await userIdOf(page);
  await openJoinStep(page);
  const recent = page.locator('.recent');
  await expect(recent.locator('.go')).toHaveText(`${code}Ana · player`);
  await expect(recent).not.toContainText(id);
  const recentBox = await recent.boundingBox();
  const codeBox = await roomCode(page).boundingBox();
  expect(recentBox?.y).toBeLessThan(codeBox?.y ?? 0);

  await roomCode(page).fill('WXYZ6789');
  await recent.locator('.go').click();
  await entered(page);
  await expect(page.locator('.av.me')).toHaveAttribute('aria-label', 'Ana (Player, online)');

  await page.goBack();
  await page.getByRole('button', { name: `Forget ${code}` }).click();
  await expect(recent).toHaveCount(0);
  await expectStep(page, 'join');
});

// ---------- moving between steps ----------

for (const [how, goBack] of [
  ['"Back"', (page: Page) => back(page).click()],
  ['browser Back', (page: Page) => page.goBack()],
] as const)
  test(`${how} goes to the step before`, async ({ page }) => {
    await openJoinStep(page, 'Ana');
    await goBack(page);
    await expectStep(page, 'choice');
    await page.getByRole('button', { name: 'Create a room' }).click();
    await goBack(page);
    await expectStep(page, 'choice');
    await goBack(page);
    await expectStep(page, 'name');
    await expect(page).toHaveURL('/');
    await page.goBack();
    await expect(page).toHaveURL('about:blank');
  });

test('pressing "Back" twice quickly goes back only one step', async ({ page }) => {
  await openJoinStep(page, 'Ana');
  await back(page).evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expectStep(page, 'choice');
  await expect(page).toHaveURL('/start');
  expect(await page.evaluate(() => history.state as unknown)).toEqual({ n: 1 });
});

test('"Back" on a step opened directly; browser Back then does not return to it', async ({ page }) => {
  await knowName(page);
  await page.goto('about:blank');
  await page.goto('/join');
  await back(page).click();
  await expectStep(page, 'choice');
  await expect(page).toHaveURL('/start');
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('each step has its own address, kept by a reload', async ({ page }) => {
  await knowName(page);
  const origin = new URL(page.url()).origin;
  const addresses: [string, Step][] = [
    ['/', 'name'],
    ['/start', 'choice'],
    ['/join', 'join'],
    ['/new', 'create'],
    ['/r/ABCD2345', 'join'],
    ['/unknown', 'name'],
    ['//unknown', 'name'],
  ];
  for (const [address, step] of addresses) {
    await page.goto(origin + address);
    await expectStep(page, step);
    await page.reload();
    await expectStep(page, step);
  }
});

test('without a saved name every address asks the name first', async ({ browser }) => {
  const addresses: [string, Step][] = [
    ['/start', 'choice'],
    ['/join', 'join'],
    ['/new', 'create'],
    ['/r/ABCD2345', 'join'],
  ];
  for (const [address, step] of addresses) {
    const page = await newPage(browser);
    await page.goto(address);
    await expectStep(page, 'name');
    await continueWithName(page, 'Ana');
    await expectStep(page, step);
    await expect(page).toHaveURL(address);
  }
});

test('browser Back after a link that asked my name shows it again; "Back" goes to the choice', async ({ page }) => {
  await page.goto('/r/ABCD2345');
  await continueWithName(page, 'Anna');
  await expect(roomCode(page)).toHaveValue('ABCD2345');
  await page.goBack();
  await expectStep(page, 'name');
  await expect(page.getByLabel('Your name')).toHaveValue('Anna');
  await continueWithName(page, 'Ana');
  await expectStep(page, 'join');
  await expect(roomCode(page)).toHaveValue('ABCD2345');
  await back(page).click();
  await expectStep(page, 'choice');
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('what I typed is kept between steps and languages, stays out of the address, and a reload forgets it', async ({
  browser,
  page,
}) => {
  const { code } = await otherRoom(browser);
  await joinAsPlayer(page, code, 'Ana');
  const ownId = await userIdOf(page);
  const typedId = '0b1c2d3e-4f50-4617-8899-aabbccddeeff';
  const uid = page.getByLabel('User ID');
  const expectNothingLeaked = async () => {
    expect(new URL(page.url()).pathname).toMatch(/^\/(start|join|new)?$/);
    expect(Object.keys(await page.evaluate(() => history.state as object))).toEqual(['n']);
  };
  const expectKept = async () => {
    await expect(roomCode(page)).toHaveValue('WXYZ6789');
    await expect(uid).toBeVisible();
    await expect(uid).toHaveValue(typedId);
  };

  await openJoinStep(page);
  await openUserId(page);
  await roomCode(page).fill('wxyz6789');
  await uid.fill(typedId);
  await expectNothingLeaked();
  await back(page).click();
  await expectStep(page, 'choice');
  await expectNothingLeaked();
  await back(page).click();
  await expectStep(page, 'name');
  await expectNothingLeaked();
  await continueWithName(page, 'Bia');
  await page.getByRole('button', { name: 'Join a room' }).click();
  await expectKept();
  await expect(page.getByText('Your name: Bia')).toBeVisible();

  await page.getByRole('button', { name: 'PT' }).click();
  await expect(title(page)).toHaveText('Entrar numa sala');
  await expect(page.getByLabel('Código da sala')).toHaveValue('WXYZ6789');
  await expect(page.getByLabel('ID do usuário')).toHaveValue(typedId);
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expectKept();

  await page.reload();
  await expect(roomCode(page)).toHaveValue('');
  await expect(uid).toBeHidden();
  await expect(uid).toHaveValue(ownId);
  await expect(page.getByText('Your name: Bia')).toBeVisible();
});

test('the steps work when the browser stores nothing', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await openJoinStep(page, 'Ana');
  await expect(page.getByText('Your name: Ana')).toBeVisible();
  await roomCode(page).fill(code);
  await joinButton(page).click();
  await entered(page);
  await leaveRoom(page);
  await expectStep(page, 'join');
  await expect(page.getByText('Your name: Ana')).toBeVisible();
});

// ---------- links ----------

test('a room link fills the join step but does not enter; so does a reload in the room', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  await knowName(page);
  await page.goto(`/r/${code}`);
  await expect(roomCode(page)).toHaveValue(code);
  await page.reload();
  await expect(roomCode(page)).toHaveValue(code);
  await joinButton(page).click();
  await entered(page);
  await page.reload();
  await expectStep(page, 'join');
  await expect(roomCode(page)).toHaveValue(code);
});

for (const known of [true, false])
  test(`a narrator link ${known ? 'with' : 'without'} a saved name`, async ({ browser, page }) => {
    const { code, gmKey } = await otherRoom(browser);
    if (known) await knowName(page, 'Caio');
    await page.goto(`/r/${code}#gm=${gmKey}`);
    if (!known) {
      await expectStep(page, 'name');
      expect(page.url()).not.toContain(gmKey);
      await continueWithName(page, 'Caio');
    }
    await expect(roomCode(page)).toHaveValue(code);
    await expect(page).toHaveURL(`/r/${code}`);
    await joinButton(page).click();
    await entered(page);
    await expect(page.locator('.av.me')).toHaveAttribute('aria-label', 'Caio (Narrator, online)');
  });

for (const inRoom of [false, true])
  test(`links pasted into a tab ${inRoom ? 'inside the room' : 'on its filled join step'}`, async ({
    browser,
    page,
  }) => {
    const { code, gmKey } = await otherRoom(browser);
    await openJoinStep(page, 'Ana');
    const oldKey = await oldStyleMember(page, code, 'Old');
    await page.goto(`/r/${code}`);
    if (inRoom) {
      await joinButton(page).click();
      await entered(page);
    }
    for (const link of [`gm=${gmKey}`, `k=${oldKey}`]) {
      // only the part after # is new, so the page does not load again
      await page.goto(`/r/${code}#${link}`);
      await expectStep(page, 'join');
      await expect(page).toHaveURL(`/r/${code}`);
      await expect(roomCode(page)).toHaveValue(code);
      const uid = page.getByLabel('User ID');
      if (link.startsWith('gm')) {
        await expect(uid).toBeHidden();
        if (!inRoom) continue;
        // still the same player: the role this User ID has in the room wins
        await joinButton(page).click();
        await entered(page);
        await expect(page.locator('.av.me')).toHaveAttribute('aria-label', 'Ana (Player, online)');
      } else {
        await expect(uid).toBeVisible();
        await expect(uid).toHaveValue(oldKey);
      }
    }
    // no Back or Forward brings a key back to the address bar
    await page.evaluate(() => {
      const seen: string[] = [];
      Object.assign(window, { seen });
      addEventListener('popstate', () => seen.push(location.hash), { capture: true });
    });
    await page.goBack();
    await expectStep(page, 'choice');
    await page.goForward();
    await expectStep(page, 'join');
    const seen = await page.evaluate(() => (window as unknown as { seen?: string[] }).seen ?? []);
    expect(seen.join('')).toBe('');
    expect(new URL(page.url()).hash).toBe('');
  });

// ---------- coming back from a room ----------

test('browser Back in a room entered with "Join" or from Recent rooms: join step, then choice', async ({
  browser,
  page,
}) => {
  const { code } = await otherRoom(browser);
  await joinAsPlayer(page, code, 'Ana');
  await page.goBack();
  await expectStep(page, 'join');
  await expect(roomCode(page)).toHaveValue('');
  await expect(page).toHaveURL('/join');

  await page.locator('.recent .go').click();
  await entered(page);
  await page.goBack();
  await expectStep(page, 'join');
  // Forward does not enter the room by itself
  await page.goForward();
  await expect(page).toHaveURL(`/r/${code}`);
  await expect(roomCode(page)).toHaveValue(code);
  await page.goBack();
  await expectStep(page, 'choice');
  await page.goBack();
  await expectStep(page, 'name');
});

test('browser Back in a room I just created', async ({ page }) => {
  await createRoom(page, 'Rui');
  await page.goBack();
  await expectStep(page, 'join');
  await expect(page).toHaveURL('/join');
  await expect(page.locator('.recent .go')).toHaveCount(1);
  await page.goBack();
  await expectStep(page, 'choice');

  // "Leave room" leaves no create step behind either
  await page.getByRole('button', { name: 'Create a room' }).click();
  await createButton(page).click();
  await entered(page);
  await leaveRoom(page);
  await expectStep(page, 'join');
  await page.goBack();
  await expectStep(page, 'choice');
});

test('browser Back in a room that opened in the role my User ID has there', async ({ browser, page }) => {
  const { narrator, code } = await otherRoom(browser);
  await joinWithId(page, code, await userIdOf(narrator), 'Ana');
  await expect(page.locator('.av.me.gm')).toBeVisible();
  // name, choice, join, room: opening it again in the other role added no entry
  expect(await page.evaluate(() => history.state as unknown)).toEqual({ n: 3 });
  await page.goBack();
  await expectStep(page, 'join');
  await page.goBack();
  await expectStep(page, 'choice');
});

test('after "Leave room" or a reload in the room, one Back shows the choice step', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  await joinAsPlayer(page, code, 'Ana');
  const id = await userIdOf(page);
  await leaveRoom(page);
  await expectStep(page, 'join');
  await expect(roomCode(page)).toHaveValue('');
  await expect(page.getByLabel('User ID')).toHaveValue(id);
  await expect(page.locator('.recent .go')).toContainText(code);
  await expect(page.locator('.notice')).toHaveCount(0);
  await page.goBack();
  await expectStep(page, 'choice');

  await page.getByRole('button', { name: 'Join a room' }).click();
  await page.locator('.recent .go').click();
  await entered(page);
  await page.reload();
  await expectStep(page, 'join');
  await back(page).click();
  await expectStep(page, 'choice');
  await expect(page).toHaveURL('/start');
});

test('browser Back leaves the app when the room link was the first page', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  await knowName(page);
  await page.goto('about:blank');
  await page.goto(`/r/${code}`);
  await joinButton(page).click();
  await entered(page);
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('on a new device, Back from the room of a link shows the join step, then leaves the app', async ({
  browser,
  page,
}) => {
  const { code } = await otherRoom(browser);
  await page.goto(`/r/${code}`);
  await continueWithName(page, 'Ana');
  await joinButton(page).click();
  await entered(page);
  await page.goBack();
  await expectStep(page, 'join');
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

test('browser Back takes only this tab out of the room', async ({ browser }) => {
  const { narrator, code } = await otherRoom(browser);
  const phone = await browser.newContext();
  const first = await phone.newPage();
  await joinAsPlayer(first, code, 'Ana');
  const second = await phone.newPage();
  await joinAsPlayer(second, code, 'Ana');
  const tablet = await newPage(browser);
  await joinWithId(tablet, code, await userIdOf(first));
  await entered(tablet);
  await narrator.getByRole('button', { name: /^Ana \(/ }).click();
  await expect(narrator.locator('.minfo')).toContainText('Online: 3 connections');

  await first.goBack();
  await expectStep(first, 'join');
  await expect(narrator.locator('.minfo')).toContainText('Online: 2 connections');
  await expect(second.locator('.av.me')).toBeVisible();
  await expect(tablet.locator('.av.me')).toBeVisible();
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
      const buttons = [...document.querySelectorAll<HTMLButtonElement>('.menu button')];
      buttons.find((b) => b.textContent === 'Leave room')?.click();
    }, how);
    await expectStep(page, 'join');
    await expect(notes(narrator)).toHaveValue('Owes Rui a favour');
  });

test('a notice shows on the join step until I change step', async ({ browser, page }) => {
  const { narrator, code } = await otherRoom(browser);
  await joinAsPlayer(page, code, 'Ana');
  await narrator.getByRole('button', { name: /^Ana \(/ }).click();
  await narrator.getByRole('button', { name: 'Delete character' }).click();
  await narrator.getByRole('button', { name: 'Tap again to confirm' }).click();
  await expectStep(page, 'join');
  await expect(page.locator('.notice')).toHaveText('The narrator removed you from the room.');
  await back(page).click();
  await expectStep(page, 'choice');
  await expect(page.locator('.notice')).toHaveCount(0);
  await page.getByRole('button', { name: 'Join a room' }).click();
  await expectStep(page, 'join');
  await expect(page.locator('.notice')).toHaveCount(0);
});

test('an untouched User ID field follows a change made in another tab', async ({ browser }) => {
  const { narrator, code } = await otherRoom(browser);
  const phone = await browser.newContext();
  const room = await phone.newPage();
  await joinAsPlayer(room, code, 'Ana');
  const oldId = await userIdOf(room);
  const home = await phone.newPage();
  await openJoinStep(home);
  await expect(home.getByLabel('User ID')).toHaveValue(oldId);

  await room.getByRole('button', { name: 'Menu' }).click();
  await room.getByRole('button', { name: 'Change my User ID' }).click();
  await room.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(room.locator('.keyscreen')).toBeVisible();
  const newId = await userIdOf(room);
  expect(newId).not.toBe(oldId);

  await back(home).click();
  await home.getByRole('button', { name: 'Join a room' }).click();
  await expect(home.getByLabel('User ID')).toHaveValue(newId);
  await roomCode(home).fill(code);
  await joinButton(home).click();
  await entered(home);
  await expect(home.locator('input[data-k=name]')).toHaveValue('Ana');
  await expect(narrator.locator('.avatars .av')).toHaveCount(2);
});

// ---------- errors and waiting ----------

test('joining without a full room code; the error goes with the step', async ({ page }) => {
  await openJoinStep(page, 'Ana');
  await joinButton(page).click();
  await expect(page.getByRole('alert')).toHaveText('The code has 8 characters (or 6 for older rooms).');
  await back(page).click();
  await page.getByRole('button', { name: 'Join a room' }).click();
  await expectStep(page, 'join');
  await expect(page.getByRole('alert')).toHaveText('');
});

/** Holds back the answers to "Create room" until `answer` is called; `asked` counts the requests. */
async function holdCreate(page: Page) {
  const held: { asked: number; answer: (status: number) => void } = { asked: 0, answer: () => undefined };
  const status = new Promise<number>((resolve) => (held.answer = resolve));
  await page.route('**/api/rooms', async (route) => {
    held.asked += 1;
    const json = { code: 'WXYZ6789', gmKey: 'key' };
    // fails when the page has dropped the request, which is what leaving the step does
    await route.fulfill({ status: await status, json }).catch(() => undefined);
  });
  return held;
}

test('"Create room" cannot be pressed twice, also after a language change; an error allows another try', async ({
  page,
}) => {
  await openCreateStep(page, 'Bia');
  const held = await holdCreate(page);
  await createButton(page).click();
  await expect(createButton(page)).toBeDisabled();
  await page.getByRole('button', { name: 'PT' }).click();
  await expect(page.getByRole('button', { name: 'Criar sala', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(createButton(page)).toBeDisabled();
  held.answer(500);
  await expect(page.getByRole('alert')).toHaveText('Could not create a room right now.');
  expect(held.asked).toBe(1);
  await expectStep(page, 'create');

  await page.unroute('**/api/rooms');
  await createButton(page).click();
  await entered(page);
});

for (const status of [200, 500])
  test(`an answer ${status} to "Create room" after I went back is dropped`, async ({ page }) => {
    await openCreateStep(page, 'Bia');
    const held = await holdCreate(page);
    await createButton(page).click();
    await expect.poll(() => held.asked).toBe(1);
    await back(page).click();
    await expectStep(page, 'choice');
    held.answer(status);
    await page.unrouteAll({ behavior: 'wait' });
    await expectStep(page, 'choice');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.getByRole('button', { name: 'Join a room' }).click();
    await expectStep(page, 'join');
    await expect(page.locator('.recent')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('pocket-shot:gmkeys'))).toBeNull();
  });

// ---------- open questions, keyboard, focus and size ----------

test('an open question closes without an answer when I go back', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  await joinAsPlayer(page, code, 'Ana');
  const id = await userIdOf(page);
  const question = page.getByRole('alertdialog');

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Change my User ID' }).click();
  await expect(question).toBeVisible();
  await page.goBack();
  await expectStep(page, 'join');
  await expect(question).toHaveCount(0);

  await openUserId(page);
  await page.getByRole('button', { name: 'Forget this User ID' }).click();
  await expect(question).toBeVisible();
  await page.goBack();
  await expectStep(page, 'choice');
  await expect(question).toHaveCount(0);
  expect(await userIdOf(page)).toBe(id);
});

test('the app QR code closes when the step changes', async ({ page }) => {
  await page.goto('/');
  await continueWithName(page, 'Ana');
  await page.goBack();
  await page.getByRole('button', { name: 'Show app QR' }).click();
  await expect(page.locator('.overlay')).toBeVisible();
  await page.goForward();
  await expectStep(page, 'choice');
  await expect(page.locator('.overlay')).toHaveCount(0);
});

test('the round buttons are on the name step only', async ({ page }) => {
  await page.goto('/');
  // what a browser that can install the app sends
  const offerInstall = () => page.evaluate(() => dispatchEvent(new Event('beforeinstallprompt')));
  await offerInstall();
  await expect(page.locator('.fab')).toHaveCount(2);
  await continueWithName(page, 'Ana');
  await offerInstall();
  await expectStep(page, 'choice');
  await expect(page.locator('.fab')).toHaveCount(0);
  for (const step of ['join', 'create'] as const) {
    await page.getByRole('button', { name: TITLES[step] }).click();
    await expectStep(page, step);
    await expect(page.locator('.fab')).toHaveCount(0);
    await back(page).click();
    await expectStep(page, 'choice');
  }
});

test('Enter in the room code and in the User ID field joins', async ({ browser, page }) => {
  const { code } = await otherRoom(browser);
  await knowName(page);
  for (const field of ['Room code', 'User ID']) {
    await page.goto('about:blank');
    await page.goto(`/r/${code}`);
    await openUserId(page);
    await page.getByLabel(field).press('Enter');
    await entered(page);
  }
});

test('a step change moves the focus to the title; nothing has it when the app opens', async ({ page }) => {
  const nothingFocused = () => page.evaluate(() => document.activeElement === document.body);
  await page.goto('/');
  expect(await nothingFocused()).toBe(true);
  await continueWithName(page, 'Ana');
  await expectStep(page, 'choice');
  await expect(title(page)).toBeFocused();
  await page.getByRole('button', { name: 'Join a room' }).click();
  await expectStep(page, 'join');
  await expect(title(page)).toBeFocused();
  await page.goBack();
  await expectStep(page, 'choice');
  await expect(title(page)).toBeFocused();
  await page.goBack();
  await expectStep(page, 'name');
  await expect(title(page)).toBeFocused();
  for (const address of ['/start', '/join', '/new']) {
    await page.goto(address);
    await expect(title(page)).toBeVisible();
    expect(await nothingFocused()).toBe(true);
  }
});

test('a step opens at its top, also with browser Forward', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 300 } })).newPage();
  await openJoinStep(page, 'Ana');
  await joinButton(page).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await page.goBack();
  await expectStep(page, 'choice');
  await page.goForward();
  await expectStep(page, 'join');
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('the steps fit a 360 x 640 phone in both languages', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 640 } })).newPage();
  await knowName(page);
  for (const lang of ['PT', 'EN']) {
    await page.goto('/');
    await page.getByRole('button', { name: lang }).click();
    for (const address of ['/', '/start', '/join', '/new']) {
      await page.goto(address);
      const size = await page.evaluate(() => {
        const { scrollWidth, scrollHeight } = document.documentElement;
        const buttons = document.querySelectorAll<HTMLElement>('.back, .choice, .primary');
        return { scrollWidth, scrollHeight, buttons: [...buttons].map((b) => b.offsetHeight) };
      });
      expect(size.scrollWidth, address).toBeLessThanOrEqual(360);
      if (address === '/' || address === '/start') expect(size.scrollHeight, address).toBeLessThanOrEqual(640);
      expect(Math.min(...size.buttons), address).toBeGreaterThanOrEqual(44);
    }
  }
});
