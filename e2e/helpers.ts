import { expect, type Page } from '@playwright/test';

/**
 * Waits until the room answered the join (the own avatar is drawn), then closes the "Your User ID" screen if it
 * opened. It opens by itself only on the first join of a browser context, so most joins have none.
 */
export async function entered(page: Page): Promise<void> {
  await expect(page.locator('.avatars .av.me')).toBeVisible();
  const screen = page.locator('.keyscreen');
  if (await screen.isVisible()) await closeKeyScreen(page);
}

/** Fills the home screen and creates a room as narrator; returns the room code. */
export async function createRoom(page: Page, name: string): Promise<string> {
  await page.goto('/');
  await page.getByLabel('Your name').fill(name);
  await page.getByText('Narrator', { exact: true }).click();
  await page.getByRole('button', { name: 'Create room' }).click();
  await entered(page);
  const chip = await page.locator('.codechip').innerText();
  return chip.replace(/\s+/g, '').slice(-8);
}

/**
 * Joins a room as a player from the home screen with this device's User ID. A new player has no sheet; unless
 * `sheet: false`, "Create my character sheet" is pressed so the sheet and the roll buttons are there.
 */
export async function joinAsPlayer(page: Page, code: string, name: string, o: { sheet?: boolean } = {}) {
  await page.goto('/');
  await page.getByLabel('Your name').fill(name);
  await page.getByText('Player', { exact: true }).click();
  await page.getByLabel('Room code').fill(code);
  await page.getByRole('button', { name: 'Join' }).click();
  await entered(page);
  if (o.sheet === false) return;
  const create = page.getByRole('button', { name: 'Create my character sheet' });
  if (await create.isVisible()) await create.click();
  await expect(page.getByRole('button', { name: 'Pick to roll: Recollection' })).toBeAttached();
}

export async function closeKeyScreen(page: Page): Promise<void> {
  const screen = page.locator('.keyscreen');
  await expect(screen).toBeVisible();
  await screen.getByRole('button', { name: 'Close' }).click();
  await expect(screen).toBeHidden();
}

/** The User ID this device holds (what its key screen shows and its home field is filled with). */
export async function userIdOf(page: Page): Promise<string> {
  const id = await page.evaluate(
    () => (JSON.parse(localStorage.getItem('pocket-shot:userid') ?? '{}') as { id?: string }).id ?? '',
  );
  expect(id).not.toBe('');
  return id;
}

/** Types a room code and a User ID on the home screen and presses Join (with a name, which a join always needs). */
export async function joinWithId(page: Page, code: string, id: string, name = 'Visitor'): Promise<void> {
  await page.goto('/');
  const nameField = page.getByLabel('Your name');
  if (!(await nameField.inputValue())) await nameField.fill(name);
  await page.getByLabel('Room code').fill(code);
  await page.getByLabel('User ID').fill(id);
  await page.getByRole('button', { name: 'Join' }).click();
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
