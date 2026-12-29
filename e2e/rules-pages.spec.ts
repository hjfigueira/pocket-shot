import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { createButton, entered } from './helpers.js';

const PAGES = [
  { path: '/regras', lang: 'pt', button: 'Criar uma sala', heading: 'Regras de One Page RPG', last: 'A regra de ouro' },
  { path: '/rules', lang: 'en', button: 'Create a room', heading: 'One Page RPG rules', last: 'The golden rule' },
];

const panelsOf = (lang: string) =>
  JSON.parse(readFileSync(`client/src/content/rules.${lang}.json`, 'utf8')) as string[];
const createBox = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

for (const { path, lang, button, heading, last } of PAGES) {
  test.describe(path, () => {
    test.describe('without JavaScript', () => {
      test.use({ javaScriptEnabled: false });

      test('has the whole rules, with the button above and below them', async ({ page }) => {
        const html = await (await page.goto(path))?.text();
        for (const panel of panelsOf(lang)) expect(html).toContain(panel);

        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
        const end = page.getByRole('heading', { name: last });
        await expect(end).toBeVisible();
        const buttons = page.getByRole('link', { name: button });
        await expect(buttons).toHaveCount(2);
        const top = async (part: typeof end) => (await part.boundingBox())?.y ?? NaN;
        expect(await top(buttons.first())).toBeLessThan(await top(page.locator('article').first()));
        expect(await top(buttons.last())).toBeGreaterThan(await top(end));
      });
    });

    test('fits a 360 px phone: nothing is cut or scrolls sideways', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const wrong = await page.evaluate(() => {
        const outside = [...document.querySelectorAll('.rules-page *')].filter((el) => {
          const { left, right, width } = el.getBoundingClientRect();
          return width > 0 && (left < 0 || right > innerWidth);
        });
        const cut = [...document.querySelectorAll<HTMLElement>('.rules-page *:not(svg, svg *)')].filter(
          (el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1,
        );
        const sideways = document.documentElement.scrollWidth > innerWidth;
        return [...(sideways ? ['page'] : []), ...[...outside, ...cut].map((el) => el.outerHTML.slice(0, 80))];
      });
      expect(wrong).toEqual([]);
    });
  });
}

test('each page links to the other language', async ({ page }) => {
  await page.goto('/rules');
  await page.getByRole('link', { name: 'Português' }).click();
  await expect(page).toHaveURL('/regras');
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL('/rules');
});

test('"Create a room" opens that box; a room exists only after the name and "Create room"', async ({ page }) => {
  let roomsMade = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST') roomsMade += 1;
  });
  await page.goto('/rules');
  await page.getByRole('link', { name: 'Create a room' }).first().click();
  await expect(createBox(page, 'Create a room')).toHaveAttribute('aria-expanded', 'true');
  await expect(page).toHaveURL('/');
  await createButton(page).click();
  await expect(page.getByLabel('Your name')).toBeFocused();
  expect(roomsMade).toBe(0);

  await page.getByLabel('Your name').fill('Ana');
  await createButton(page).click();
  await entered(page);
  expect(roomsMade).toBe(1);
});

test('the home screen takes the language of the rules page', async ({ page }) => {
  await page.goto('/regras');
  await page.getByRole('link', { name: 'Criar uma sala' }).last().click();
  await expect(createBox(page, 'Criar uma sala')).toHaveAttribute('aria-expanded', 'true');
});

test('a language chosen on the device stays', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await page.goto('/regras');
  await page.getByRole('link', { name: 'Criar uma sala' }).first().click();
  await expect(createBox(page, 'Create a room')).toHaveAttribute('aria-expanded', 'true');
});

test('the home screen links to the rules in its language', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Rules' })).toHaveAttribute('href', '/rules');
  await page.getByRole('button', { name: 'PT', exact: true }).click();
  await page.getByRole('link', { name: 'Regras' }).click();
  await expect(page).toHaveURL('/regras');
});

test('offline after reading the rules, the home screen still opens', async ({ page, context }) => {
  await page.goto('/');
  // the service worker must control the page, or the visit below would not go through it
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve));
  });
  await page.goto('/rules');
  await expect(page.getByRole('heading', { level: 1, name: 'One Page RPG rules' })).toBeVisible();
  await context.setOffline(true);
  await page.goto('/');
  await expect(createBox(page, 'Create a room')).toBeVisible();
  await expect(page.locator('.rules-page')).toHaveCount(0);
});
