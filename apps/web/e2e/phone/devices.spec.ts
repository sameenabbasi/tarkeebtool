import { type Browser, devices, expect, type Page, test } from '@playwright/test';
import { LEARNER_STATE } from '../learner.ts';
import { measure, smallFields, smallTargets } from './checks.ts';
import { open } from './routes.ts';

/**
 * Beyond the two phones the projects emulate (plan 6b): the smallest and largest phones people
 * carry, each on its side, and an iPad Mini both ways, in both engines. On each: no page wider than
 * the screen, no field under 16 px, every control at least 44 × 44; in the editor a tap on a word
 * brings its menu up whole on screen, with the word still showing above a sheet.
 */

const DEVICES = [
  'iPhone SE',
  'iPhone SE landscape',
  'iPhone 15 Pro Max',
  'iPhone 15 Pro Max landscape',
  'Pixel 7',
  'Pixel 7 landscape',
  'iPad Mini',
  'iPad Mini landscape',
] as const;

const PAGES = [
  '/',
  '/preview/blank',
  '/preview/examples/ex03',
  '/preview/examples/ex01',
  '/vocab/isms',
  '/terms',
  '/whats-new',
  '/grammar',
] as const;

async function on(browser: Browser, device: string) {
  const desc = devices[device];
  if (!desc) throw new Error(`no device ${device}`);
  const { defaultBrowserType: _, ...d } = desc;
  const context = await browser.newContext({ ...d, storageState: LEARNER_STATE });
  return { context, page: await context.newPage() };
}

async function menuOnScreen(p: Page) {
  const host = p.getByTestId('diagram-host');
  const word = host.locator('button[data-part-id]').filter({ hasText: /^مِنَ$/ });
  await word.tap();
  const menu = p.getByRole('dialog', { name: 'Choose the label of مِنَ' }).last();
  await expect(menu).toBeVisible();
  await p.waitForTimeout(450);
  const vp = p.viewportSize() ?? { width: 0, height: 0 };
  const m = await menu.boundingBox();
  const w = await word.boundingBox();
  if (!m || !w) throw new Error('no menu or word');
  expect(m.x, 'the menu starts on screen').toBeGreaterThanOrEqual(-1);
  expect(m.y, 'the menu starts on screen').toBeGreaterThanOrEqual(-1);
  expect(m.x + m.width, 'the menu ends on screen').toBeLessThanOrEqual(vp.width + 1);
  expect(m.y + m.height, 'the menu ends on screen').toBeLessThanOrEqual(vp.height + 1);
  // A popover on a wide screen (an iPad): no sheet. (boundingBox() would wait for one.)
  const frame = p.locator('[data-sheet]:not([data-modal])');
  const sheet = (await frame.count()) ? await frame.boundingBox() : null;
  if (sheet && sheet.width < vp.width - 1) {
    // A side sheet (on its side): the word is left of it.
    expect(w.x + w.width, 'the word is beside the side sheet').toBeLessThanOrEqual(sheet.x + 1);
  } else if (sheet) {
    expect(w.y + w.height, 'the word is above the sheet').toBeLessThanOrEqual(sheet.y + 1);
  }
  expect(await smallTargets(p), 'menu controls under 44 × 44').toEqual([]);
}

for (const device of DEVICES) {
  test(`${device}: every page fits, every control fits a finger, the menu shows whole`, async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const { context, page: p } = await on(browser, device);
    try {
      for (const path of PAGES) {
        await open(p, path);
        const { width, sticksOut } = await measure(p);
        expect
          .soft(width, `${path} sticks out: ${sticksOut.join(', ')}`)
          .toBeLessThanOrEqual(p.viewportSize()?.width ?? 0);
        expect.soft(await smallFields(p), `${path}: fields under 16 px`).toEqual([]);
        expect.soft(await smallTargets(p), `${path}: controls under 44 × 44`).toEqual([]);
      }
      await open(p, '/preview/blank');
      await menuOnScreen(p);
    } finally {
      await context.close();
    }
  });
}
