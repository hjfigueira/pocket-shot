import { expect, test, type Browser, type Page, type WebSocketRoute } from '@playwright/test';
import { createRoom, joinAsPlayer } from './helpers.js';

// one after the other, for the same reason as in playwright.config.ts: 3D scenes need the whole processor
test.describe.configure({ mode: 'default' });

/** The result needs 3 still seconds after the throw, and a CI machine without a GPU draws few frames. */
const SETTLE_TIMEOUT = 45_000;

// a page left open would go on drawing its dice, and slow down the tests after it
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

const overlayOf = (page: Page) => page.locator('.dice3d-overlay');
const resultOf = (page: Page) => page.locator('.dice3d-result');

/** A narrator, and a player with 3D dice on who picked two attributes: the dice wait for the throw. */
async function diceOnTheTable(browser: Browser, prepare?: (phone: Page) => Promise<void>) {
  const gm = await (await browser.newContext()).newPage();
  const code = await createRoom(gm, 'Rui');
  const context = await browser.newContext({ permissions: ['accelerometer', 'gyroscope'] });
  const phone = await context.newPage();
  await prepare?.(phone);
  await joinAsPlayer(phone, code, 'Ana');
  // a new sheet has only zeros, and an attribute at 0 has no dice
  await phone.getByRole('button', { name: 'Increase Recollection' }).click();
  await phone.getByRole('button', { name: 'Increase Acuity' }).click();
  await phone.getByRole('button', { name: 'Menu' }).click();
  await phone.locator('[data-a="3ddice"]').check();
  await phone.getByRole('button', { name: 'Menu' }).click();
  await phone.getByRole('button', { name: 'Pick to roll: Recollection' }).click();
  await phone.getByRole('button', { name: 'Pick to roll: Acuity' }).click();
  await expect(overlayOf(phone).getByRole('button', { name: 'Roll' })).toBeEnabled();
  return { gm, phone };
}

/** Moves the device to and fro, 20 readings a second as a phone does, for this long. */
async function shake(page: Page, milliseconds: number) {
  await page.evaluate(async (duration) => {
    const end = performance.now() + duration;
    for (let x = 20; performance.now() < end; x = -x) {
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x, y: 5, z: 0 } }));
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }, milliseconds);
}

/**
 * Regression: the 3D dice toggle used the selector `[data-a=3ddice]`, which is invalid
 * (a value starting with a digit must be quoted). It threw inside drawMenu and broke the
 * whole room render, so the menu never opened. These tests open the menu and use the toggle.
 */

test('the menu opens from the cog button and has the 3D dice toggle', async ({ browser }) => {
  const gm = await (await browser.newContext()).newPage();
  const code = await createRoom(gm, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');

  const menuButton = phone.getByRole('button', { name: 'Menu' });
  await menuButton.click();

  const menu = phone.locator('.menu');
  await expect(menu).toBeVisible();
  await expect(menu).toHaveClass(/open/);

  // the toggle is rendered and checkable
  const toggle = phone.locator('[data-a="3ddice"]');
  await expect(toggle).toBeVisible();
  await toggle.check();
  await expect(toggle).toBeChecked();

  // the choice is persisted
  const stored = await phone.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('pocket-shot:settings') ?? '{}') as { threeDdice?: boolean };
    return s.threeDdice;
  });
  expect(stored).toBe(true);

  // narrators do not roll, so their menu has no toggle
  await gm.getByRole('button', { name: 'Menu' }).click();
  await expect(gm.locator('.menu')).toHaveClass(/open/);
  await expect(gm.locator('[data-a="3ddice"]')).toHaveCount(0);
});

test('the Roll button throws the dice; the result waits for a tap and the room gets the same one', async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const { gm, phone } = await diceOnTheTable(browser);
  const overlay = overlayOf(phone);
  await expect(overlay.locator('.dice3d-canvas')).toBeVisible();
  await expect(overlay.locator('.dice3d-info')).toHaveText('Shake to roll');
  await expect(overlay.locator('.dice3d-legend li')).toHaveText(['Recollection', 'Acuity', 'Lucky']);
  await expect(gm.locator('.rollcard')).toHaveCount(0); // nothing was sent yet

  await overlay.getByRole('button', { name: 'Roll' }).click();
  await expect(overlay.locator('.dice3d-info')).toHaveText('Rolling…');
  await expect(overlay.getByRole('button', { name: 'Close' })).toBeHidden();

  const result = resultOf(phone);
  await expect(result).toBeVisible({ timeout: SETTLE_TIMEOUT });
  await expect(result).not.toContainText('Offline');
  const card = gm.locator('.rollcards .rollcard');
  await expect(card).toHaveCount(1);
  await expect(result.locator('.ra').nth(0).locator('use')).toHaveCount(2);
  await expect(result.locator('.ra').nth(1).locator('use')).toHaveCount(2);
  // the same dice and hits, drawn from what the device computed and from what the server sent
  const drawn = (page: Page, selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((e) => [
        e.querySelector('strong')?.textContent,
        ...[...e.querySelectorAll('use')].map((die) => die.getAttribute('href')),
      ]);
  expect(await drawn(gm, '.rollcards .rollcard')).toEqual(await drawn(phone, '.dice3d-result'));

  // it stays until the tap (the card of a normal roll goes away after 7 seconds)
  await phone.waitForTimeout(7500);
  await expect(result).toBeVisible();
  await result.click();
  await expect(overlay).toHaveCount(0);
});

test('shaking the device throws the dice, and they roll until it stops', async ({ browser }) => {
  test.setTimeout(90_000);
  const { gm, phone } = await diceOnTheTable(browser);
  const info = overlayOf(phone).locator('.dice3d-info');
  // held as usual, with the top raised: the dice also have to settle on a sloping table
  await phone.evaluate(() =>
    window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 45, gamma: 0 })),
  );
  await shake(phone, 6000); // much longer than the 3 still seconds
  await expect(info).toHaveText('Rolling…');
  await expect(resultOf(phone)).toHaveCount(0);
  await expect(resultOf(phone)).toBeVisible({ timeout: SETTLE_TIMEOUT });
  await expect(gm.locator('.rollcards .rollcard')).toHaveCount(1);
});

test('without motion access, the text points to the Roll button', async ({ browser }) => {
  const { phone } = await diceOnTheTable(browser, (page) => page.context().clearPermissions());
  await expect(overlayOf(phone).locator('.dice3d-info')).toHaveText('Tap Roll to throw the dice');
});

test('closing the dice before the throw rolls nothing', async ({ browser }) => {
  const { gm, phone } = await diceOnTheTable(browser);
  await overlayOf(phone).getByRole('button', { name: 'Close' }).click();
  await expect(overlayOf(phone)).toHaveCount(0);
  await shake(phone, 500); // the closed dice no longer listen
  await expect(overlayOf(phone)).toHaveCount(0);
  await expect(phone.locator('.rollcard')).toHaveCount(0);
  await expect(gm.locator('.rollcard')).toHaveCount(0);
});

test('when the dice settle offline, the player is told and the room gets no roll', async ({ browser }) => {
  test.setTimeout(90_000);
  let online = true;
  const sockets: WebSocketRoute[] = [];
  const { gm, phone } = await diceOnTheTable(browser, (page) =>
    page.routeWebSocket('**/ws', async (ws) => {
      if (!online) return ws.close();
      ws.connectToServer();
      sockets.push(ws);
    }),
  );
  online = false;
  await sockets.at(-1)?.close();
  await expect(phone.locator('.conn')).toHaveClass(/show/);
  await overlayOf(phone).getByRole('button', { name: 'Roll' }).click();
  await expect(resultOf(phone)).toBeVisible({ timeout: SETTLE_TIMEOUT });
  await expect(resultOf(phone)).toContainText('Offline. This roll was not sent to the room.');

  // not sent later either, when the connection is back
  online = true;
  await expect(phone.locator('.conn')).not.toHaveClass(/show/, { timeout: 20_000 });
  await expect(gm.locator('.rollcard')).toHaveCount(0);
});

test('the dice and the result fit the screen, also after the phone is turned', async ({ browser }) => {
  test.setTimeout(90_000);
  const { phone } = await diceOnTheTable(browser);
  const overlay = overlayOf(phone);
  const portrait = phone.viewportSize();
  if (!portrait) throw new Error('no viewport');
  const expectFit = async () => {
    const screen = phone.viewportSize();
    expect(await overlay.locator('.dice3d-canvas').boundingBox()).toEqual({ x: 0, y: 0, ...screen });
  };
  const roll = overlay.getByRole('button', { name: 'Roll' });
  await expectFit();
  await expect(roll).toBeInViewport({ ratio: 1 });

  await phone.setViewportSize({ width: portrait.height, height: portrait.width });
  await expectFit();
  await expect(roll).toBeInViewport({ ratio: 1 });
  await expect(overlay.locator('.dice3d-legend')).toBeInViewport({ ratio: 1 });

  await roll.click();
  await phone.setViewportSize(portrait); // turned back while the dice roll
  await expect(resultOf(phone)).toBeVisible({ timeout: SETTLE_TIMEOUT });
  await expectFit();
  await expect(resultOf(phone)).toBeInViewport({ ratio: 1 });
});

test('with 3D dice off, picking two attributes rolls without the overlay', async ({ browser }) => {
  const gm = await (await browser.newContext()).newPage();
  const code = await createRoom(gm, 'Rui');
  const phone = await (await browser.newContext()).newPage();
  await joinAsPlayer(phone, code, 'Ana');

  // the toggle starts off
  await phone.getByRole('button', { name: 'Menu' }).click();
  await expect(phone.locator('[data-a="3ddice"]')).not.toBeChecked();
  await phone.getByRole('button', { name: 'Menu' }).click();

  // pick two attributes: the normal roll happens, no overlay
  await phone.getByRole('button', { name: 'Pick to roll: Recollection' }).click();
  await phone.getByRole('button', { name: 'Pick to roll: Acuity' }).click();

  await expect(phone.locator('.dice3d-overlay')).toHaveCount(0);
  await expect(phone.locator('.rollcard').first()).toBeVisible();
});
