import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Waits until the room answered the join (the own avatar is drawn), then closes the "Your User ID" screen if it
 * opened. It opens by itself only on the first join of a browser context, so most joins have none.
 */
export async function entered(page: Page): Promise<void> {
  await expect(page.locator('.avatars .av.me')).toBeVisible();
  const screen = page.locator('.keyscreen');
  if (await screen.isVisible()) await closeKeyScreen(page);
}

/** On the name step: types the name, or "Visitor" when none is given and the field is empty, and continues. */
export async function continueWithName(page: Page, name?: string): Promise<void> {
  const field = page.getByLabel('Your name');
  if (name) await field.fill(name);
  else if (!(await field.inputValue())) await field.fill('Visitor');
  await page.getByRole('button', { name: 'Continue' }).click();
}

/** Opens the app and goes on to the choice step, from the greeting when the device has Recent rooms. */
async function openChoiceStep(page: Page, name?: string): Promise<void> {
  await page.goto('/');
  const another = page.getByRole('button', { name: 'Another room' });
  if (!(await another.isVisible())) {
    await continueWithName(page, name);
    return;
  }
  if (name) {
    await page.getByRole('button', { name: 'Change name' }).click();
    await continueWithName(page, name);
  }
  await another.click();
}

/** Opens the app and goes on to the join step. */
export async function openJoinStep(page: Page, name?: string): Promise<void> {
  await openChoiceStep(page, name);
  await page.getByRole('button', { name: 'Join a room' }).click();
}

/** Opens the app and goes on to the create step. */
export async function openCreateStep(page: Page, name?: string): Promise<void> {
  await openChoiceStep(page, name);
  await page.getByRole('button', { name: 'Create a room' }).click();
}

/** "Join" on the join and return steps; exact, because "Join a room" contains it too. */
export const joinButton = (page: Page) => page.getByRole('button', { name: 'Join', exact: true });
export const createButton = (page: Page) => page.getByRole('button', { name: 'Create room', exact: true });

/** Walks the steps and creates a room as narrator; returns the room code. */
export async function createRoom(page: Page, name: string): Promise<string> {
  await openCreateStep(page, name);
  await page.getByText('Narrator', { exact: true }).click();
  await createButton(page).click();
  await entered(page);
  const chip = await page.locator('.codechip').innerText();
  return chip.replace(/\s+/g, '').slice(-8);
}

/** Presses "I play on another device" on the name step or the join step, and returns the User ID field. */
export async function openReturnStep(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'I play on another device' }).click();
  return page.getByLabel('User ID');
}

/** Joins a room this device has not been narrator of, from the join step and with this device's User ID. */
export async function joinAsPlayer(page: Page, code: string, name: string) {
  await openJoinStep(page, name);
  await page.getByLabel('Room code').fill(code);
  await joinButton(page).click();
  await entered(page);
  await expect(page.getByRole('button', { name: 'Pick to roll: Recollection' })).toBeAttached();
}

export async function closeKeyScreen(page: Page): Promise<void> {
  const screen = page.locator('.keyscreen');
  await expect(screen).toBeVisible();
  await screen.getByRole('button', { name: 'Close' }).click();
  await expect(screen).toBeHidden();
}

/** The User ID this device holds (what its key screen shows and the return step's field is filled with). */
export async function userIdOf(page: Page): Promise<string> {
  const id = await page.evaluate(
    () => (JSON.parse(localStorage.getItem('pocket-shot:userid') ?? '{}') as { id?: string }).id ?? '',
  );
  expect(id).not.toBe('');
  return id;
}

/** Types a User ID and a room code on the return step and presses Join. */
export async function joinWithId(page: Page, code: string, id: string): Promise<void> {
  await page.goto('/return');
  await page.getByLabel('User ID').fill(id);
  await page.getByLabel('Room code').fill(code);
  await joinButton(page).click();
}

/**
 * A player character made the way the previous build made them: a join without a key, so the server picks the key.
 * Returns that per-room key. With `sheet`, the character also gets a sheet with that name.
 */
export async function oldStyleMember(page: Page, code: string, name: string, sheet = true): Promise<string> {
  return page.evaluate(
    ([c, n, withSheet]) =>
      new Promise<string>((resolve, reject) => {
        const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
        ws.onopen = () => ws.send(JSON.stringify({ t: 'join', code: c, role: 'player', name: n }));
        ws.onmessage = (e) => {
          const m = JSON.parse(e.data as string) as { t: string; token?: string };
          if (m.t !== 'joined' || !m.token) return;
          const token = m.token;
          if (withSheet) {
            const blank = [0, 0, 0, 0, 0, 0, 0, 0];
            ws.send(JSON.stringify({ t: 'sheet', sheet: { f: { name: n }, v: blank, t: blank, h: 0 } }));
          }
          // a ping answered means the sheet was stored before this socket closes
          ws.send(JSON.stringify({ t: 'ping' }));
          ws.onmessage = (p) => {
            if ((JSON.parse(p.data as string) as { t: string }).t !== 'pong') return;
            ws.close();
            resolve(token);
          };
        };
        ws.onerror = () => reject(new Error('socket failed'));
      }),
    [code, name, sheet] as const,
  );
}
