import { expect, type Page } from '@playwright/test';

/** Fills the home screen and creates a room as narrator; returns the room code. Closes the recovery key screen. */
export async function createRoom(page: Page, name: string): Promise<string> {
  await page.goto('/');
  await page.getByLabel('Your name').fill(name);
  await page.getByText('Narrator', { exact: true }).click();
  await page.getByRole('button', { name: 'Create room' }).click();
  await closeKeyScreen(page);
  const chip = await page.locator('.codechip').innerText();
  return chip.replace(/\s+/g, '').slice(-8);
}

/** Joins a room as a new player from the home screen. Closes the recovery key screen. */
export async function joinAsPlayer(page: Page, code: string, name: string): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Your name').fill(name);
  await page.getByText('Player', { exact: true }).click();
  await page.getByLabel('Room code').fill(code);
  await page.getByRole('button', { name: 'Join' }).click();
  await closeKeyScreen(page);
}

export async function closeKeyScreen(page: Page): Promise<void> {
  const screen = page.locator('.keyscreen');
  await expect(screen).toBeVisible();
  await screen.getByRole('button', { name: 'Close' }).click();
  await expect(screen).toBeHidden();
}

/** The User ID this device holds for a room and role (what its key screen shows and its home field is filled with). */
export async function userIdOf(page: Page, code: string, role: 'player' | 'gm'): Promise<string> {
  const token = await page.evaluate(
    ([c, r]) => {
      const rooms = JSON.parse(localStorage.getItem('pocket-shot:rooms') ?? '{}') as Record<string, { token?: string }>;
      return rooms[`${c}:${r}`]?.token ?? '';
    },
    [code, role],
  );
  expect(token).not.toBe('');
  return token;
}

/** Types a room code and a User ID on the home screen and presses Join (no name: the room's name is used). */
export async function joinWithId(page: Page, code: string, id: string): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Room code').fill(code);
  await page.getByLabel('User ID').fill(id);
  await page.getByRole('button', { name: 'Join' }).click();
}
