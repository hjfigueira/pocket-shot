import { expect, test, type Page } from '@playwright/test';
import {
  closeKeyScreen,
  createButton,
  createRoom,
  entered,
  joinAsPlayer,
  joinWithId,
  openCreateBox,
  openIdField,
  userIdOf,
} from './helpers.js';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function openMenu(page: Page) {
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.locator('.menu')).toHaveClass(/open/);
}

test("a device's very first join shows its User ID as text with the warning, Copy and Close, on a 360 px phone", async ({
  browser,
}) => {
  const context = await browser.newContext({
    permissions: ['clipboard-read', 'clipboard-write'],
    viewport: { width: 360, height: 640 },
  });
  const page = await context.newPage();
  await openCreateBox(page, 'Rui');
  await createButton(page).click();
  const screen = page.locator('.keyscreen');
  await expect(screen.getByRole('heading')).toHaveText('Your User ID');
  await expect(
    screen.getByText(/^This ID opens all your rooms\. Don.t share it\. Write it down to use on another device\.$/),
  ).toBeVisible();
  await expect(screen.locator('.ks-id')).toHaveText(UUID_V4);
  await expect(screen.locator('svg.qr')).toHaveCount(0);
  await expect(screen).not.toContainText('Rui');
  await expect(screen.getByRole('button')).toHaveText(['Copy', 'Go to the room']);
  expect(await screen.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const id = await screen.locator('.ks-id').innerText();
  expect(page.url()).not.toContain(id);
  const code = (await page.locator('.codechip').innerText()).replace(/\s+/g, '').slice(-8);
  await expect(screen).not.toContainText(code);

  await screen.getByRole('button', { name: 'Copy' }).click();
  await expect(screen.getByRole('status')).toHaveText('ID copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(id);
  await closeKeyScreen(page);
  expect(await userIdOf(page)).toBe(id);

  // another room on this device: no screen, the same ID
  await joinAsPlayer(page, await createRoom(await (await browser.newContext()).newPage(), 'Bia'), 'Rui');
  await expect(page.locator('.keyscreen')).toHaveCount(0);
  expect(await userIdOf(page)).toBe(id);
});

test('a new device that joins as a player sees its User ID once, in Portuguese too', async ({ browser }) => {
  const code = await createRoom(await (await browser.newContext()).newPage(), 'Rui');
  const page = await (await browser.newContext()).newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'PT' }).click();
  await page.getByLabel('Seu nome').fill('Ana');
  await page.getByRole('button', { name: 'Entrar numa sala' }).click();
  await page.getByLabel('Código da sala').fill(code);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  const screen = page.locator('.keyscreen');
  await expect(screen.getByRole('heading')).toHaveText('Seu ID do usuário');
  await expect(
    screen.getByText('Este ID abre todas as suas salas. Não compartilhe. Anote para usar em outro aparelho.'),
  ).toBeVisible();
  await expect(screen.getByRole('button')).toHaveText(['Copiar', 'Ir para a sala']);
  await screen.getByRole('button', { name: 'Ir para a sala' }).click();
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'Meu ID do usuário', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Trocar meu ID do usuário' })).toBeVisible();
});

test('the User ID popup: a tap outside closes it from the menu, but not on the way into a room', async ({
  browser,
}) => {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 640 } })).newPage();
  await openCreateBox(page, 'Rui');
  await createButton(page).click();
  const popup = page.locator('.keyscreen');
  await expect(popup).toBeVisible();
  await popup.click({ position: { x: 5, y: 5 } });
  await expect(popup).toBeVisible();
  await closeKeyScreen(page);

  await openMenu(page);
  await page.getByRole('button', { name: 'My User ID', exact: true }).click();
  await popup.locator('.ks-id').click();
  await expect(popup).toBeVisible();
  await popup.click({ position: { x: 5, y: 5 } });
  await expect(popup).toHaveCount(0);
});

test('every member has "My User ID" and "Change my User ID"; both show the same ID in every room', async ({
  browser,
}) => {
  const context = await browser.newContext();
  const narrator = await context.newPage();
  const code = await createRoom(narrator, 'Rui');
  const id = await userIdOf(narrator);
  await openMenu(narrator);
  await expect(narrator.getByRole('button', { name: 'Recovery key' })).toHaveCount(0);
  await expect(narrator.getByRole('button', { name: 'New key' })).toHaveCount(0);
  await narrator.getByRole('button', { name: 'My User ID', exact: true }).click();
  await expect(narrator.locator('.keyscreen .ks-id')).toHaveText(id);
  await closeKeyScreen(narrator);

  const other = await createRoom(await (await browser.newContext()).newPage(), 'Bia');
  const player = await context.newPage();
  await joinAsPlayer(player, other, 'Ana');
  await openMenu(player);
  await player.getByRole('button', { name: 'My User ID', exact: true }).click();
  await expect(player.locator('.keyscreen .ks-id')).toHaveText(id);
  await closeKeyScreen(player);
  expect(code).not.toBe(other);
});

test('changing my User ID: the warning, the new ID, other tabs follow, other devices go home', async ({ browser }) => {
  const one = await createRoom(await (await browser.newContext()).newPage(), 'Rui');
  const two = await createRoom(await (await browser.newContext()).newPage(), 'Bia');
  const phoneContext = await browser.newContext();
  const first = await phoneContext.newPage();
  await joinAsPlayer(first, one, 'Ana');
  const oldId = await userIdOf(first);
  const second = await phoneContext.newPage();
  await joinAsPlayer(second, one, 'Ana');
  const third = await phoneContext.newPage();
  await joinAsPlayer(third, two, 'Ana');
  const tablet = await (await browser.newContext()).newPage();
  await joinWithId(tablet, one, oldId);
  await entered(tablet);

  // cancelling changes nothing
  await openMenu(first);
  await first.getByRole('button', { name: 'Change my User ID' }).click();
  const ask = first.getByRole('alertdialog');
  await expect(ask).toContainText(
    'Your current User ID will stop working in all your rooms, on other devices and wherever it is written down. Create a new one?',
  );
  await ask.getByRole('button', { name: 'Cancel' }).click();
  expect(await userIdOf(first)).toBe(oldId);

  await openMenu(first);
  await first.getByRole('button', { name: 'Change my User ID' }).click();
  await first.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).click();
  const screen = first.locator('.keyscreen');
  await expect(screen.locator('.ks-id')).toHaveText(UUID_V4);
  const newId = await screen.locator('.ks-id').innerText();
  expect(newId).not.toBe(oldId);
  await closeKeyScreen(first);
  expect(await userIdOf(first)).toBe(newId);

  // the other device goes to the home screen with the notice, and no longer has that User ID
  await expect(
    tablet.getByText('Your User ID was changed on another device. Type the new one to continue.'),
  ).toBeVisible();
  const tabletId = await openIdField(tablet);
  await expect(tabletId).toHaveValue(UUID_V4);
  await expect(tabletId).not.toHaveValue(oldId);

  // the other tabs of this device come back by themselves with the new ID: "My User ID" shows only in a tab that
  // plays with the device's current ID, so it appears again once the tab has joined with the new one
  for (const tab of [second, third]) {
    await expect(async () => {
      const menu = tab.locator('.menu');
      if (!(await menu.evaluate((el) => el.classList.contains('open'))))
        await tab.getByRole('button', { name: 'Menu' }).click();
      const shown = await tab.getByRole('button', { name: 'My User ID', exact: true }).isVisible();
      if (!shown) await tab.getByRole('button', { name: 'Menu' }).click();
      expect(shown).toBe(true);
    }).toPass();
    await expect(tab.locator('.notice')).toHaveCount(0);
    await expect(tab.locator('.avatars .av.me')).toBeVisible();
  }

  // typing the new ID on the other device gets the character back
  await joinWithId(tablet, one, newId);
  await entered(tablet);
  await expect(tablet.locator('input[data-k=name]')).toHaveValue('Ana');
});
