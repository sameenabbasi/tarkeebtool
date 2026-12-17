import { expect, type Locator, type Page, test } from '@playwright/test';
import { open } from './routes.ts';

/**
 * Cards and pages on a phone (docs/HANDOFF-mobile.md §2b.1, §3a, §4j; phase 5): the inspector,
 * notes, Contents, How it works and the key list are full-height modal sheets that close with ×,
 * a drag down and the phone's Back, giving focus back; Save to vocab bank stays on screen; on
 * touch no key chip shows outside "With a keyboard"; with the keyboard up (a smaller visual
 * viewport, simulated) a sheet's bottom and the focused field sit above it and the action bar
 * stays away; the toast sits above the action bar, and over a sheet under the app bar.
 */
const host = (p: Page) => p.getByTestId('diagram-host');
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
/** The full-height sheet that is up; a modal sheet is itself the dialog. */
const fullSheet = (p: Page) => p.locator('[data-sheet][data-full]:not([inert])');
const actionBar = (p: Page) => p.locator('[data-action-bar]');
const more = (p: Page) => p.getByRole('button', { name: 'More' });
/** Past the sheet's 300 ms entrance. */
const settle = (p: Page) => p.waitForTimeout(400);

/** Opens ⋯ and taps one of its rows. */
async function fromMore(p: Page, row: RegExp) {
  await more(p).tap();
  const menu = p.getByRole('dialog', { name: 'More' });
  await expect(menu).toBeVisible();
  await menu.getByRole('button', { name: row }).tap();
}

/** Full height: 12 px from the top, to the bottom of the screen, across it. */
async function fullHeight(p: Page, sheet: Locator) {
  await settle(p);
  const box = await sheet.boundingBox();
  const vp = p.viewportSize() ?? { width: 0, height: 0 };
  if (!box) throw new Error('no sheet');
  expect(Math.round(box.y)).toBe(12);
  expect(Math.round(box.y + box.height)).toBe(vp.height);
  expect(Math.round(box.width)).toBe(vp.width);
}

/** Drags the sheet's grip down past a third of its height. */
async function dragDown(p: Page, sheet: Locator) {
  const grip = sheet.locator('[data-sheet-drag]').first();
  const g = await grip.boundingBox();
  const h = (await sheet.boundingBox())?.height ?? 0;
  if (!g) throw new Error('no grip');
  const x = g.x + g.width / 2;
  const y = g.y + g.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x, y + h * 0.5, { steps: 12 });
  await p.mouse.up();
}

/** Opens a sheet three times and closes it each way, checking where focus goes back to. */
async function closesEveryWay(
  p: Page,
  openIt: () => Promise<void>,
  name: RegExp,
  opener: Locator,
  closeLabel = 'Close',
) {
  const sheet = fullSheet(p);
  // ×
  await openIt();
  await expect(sheet.and(p.getByRole('dialog', { name }))).toBeVisible();
  await fullHeight(p, sheet);
  await sheet.getByRole('button', { name: closeLabel, exact: true }).tap();
  await expect(sheet).toHaveCount(0);
  await expect(opener).toBeFocused();
  // A drag down
  await openIt();
  await expect(sheet).toBeVisible();
  await settle(p);
  await dragDown(p, sheet);
  await expect(sheet).toHaveCount(0);
  await expect(opener).toBeFocused();
  // The phone's Back: the page stays.
  await openIt();
  await expect(sheet).toBeVisible();
  const url = p.url();
  await p.goBack();
  await expect(sheet).toHaveCount(0);
  expect(p.url()).toBe(url);
  await expect(opener).toBeFocused();
}

test('the inspector: a full-height sheet from ⋯; ×, a drag and Back close it', async ({
  page: p,
}) => {
  await open(p, '/preview/examples/ex01');
  await tile(p, 'قَرَأَ').tap();
  await closesEveryWay(
    p,
    () => fromMore(p, /^Inspector/),
    /^Inspector for قَرَأَ$/,
    more(p),
    'Close the inspector',
  );
  // One column, every control 44 px or more, nothing wider than the screen.
  await fromMore(p, /^Inspector/);
  const sheet = fullSheet(p);
  await settle(p);
  expect(await smallTargets(p)).toEqual([]);
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    p.viewportSize()?.width ?? 0,
  );
  // With a keyboard: `i` opens it from the word; the editor's keys don't fire inside it (x
  // would erase); Esc closes it and the word has focus again.
  await sheet.getByRole('button', { name: 'Close the inspector' }).tap();
  await expect(p.locator('[data-sheet]')).toHaveCount(0);
  await tile(p, 'قَرَأَ').focus();
  await p.keyboard.press('i');
  await expect(sheet).toBeVisible();
  await settle(p);
  await p.keyboard.press('x');
  // (The bar is behind the modal sheet, hidden from screen readers: includeHidden.)
  await expect(
    actionBar(p).getByRole('button', { name: 'Undo', includeHidden: true }),
  ).toBeDisabled();
  await p.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(tile(p, 'قَرَأَ')).toBeFocused();
});

test('notes: a full-height sheet, Save to vocab bank on screen', async ({ page: p }) => {
  await open(p, '/books/spec-examples/1');
  await tile(p, 'قَرَأَ').tap();
  await closesEveryWay(
    p,
    () => fromMore(p, /^Notes/),
    /^Notes for قَرَأَ$/,
    more(p),
    'Close the notes',
  );
  await fromMore(p, /^Notes/);
  const sheet = fullSheet(p);
  await settle(p);
  const save = sheet.getByRole('button', { name: 'Save to vocab bank' });
  await expect(save).toBeVisible();
  await expect(save).toBeInViewport({ ratio: 1 });
  expect(await smallTargets(p)).toEqual([]);
  // Focus starts on Close, not in a field: no keyboard rises by itself.
  expect(await p.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON');
});

test('Contents: a full-height sheet from the title, the list to the footer', async ({
  page: p,
}) => {
  await open(p, '/books/spec-examples/1');
  const title = p.getByRole('button', { name: /^Contents:/ });
  const sheet = fullSheet(p);
  // On touch the current sentence's square has focus (a filter would wait for a tap), from the
  // first time it opens (the books still loading).
  await title.tap();
  await expect(sheet.locator('[data-square][aria-current]')).toBeFocused();
  await sheet.getByRole('button', { name: 'Close', exact: true }).tap();
  await expect(p.locator('[data-sheet]')).toHaveCount(0);
  await closesEveryWay(p, () => title.tap(), /^Contents$/, title);
  await title.tap();
  await settle(p);
  await expect(sheet.locator('[data-square][aria-current]')).toBeFocused();
  // Library and Vocab bank at the bottom; the list runs down to the legend above them.
  const vp = p.viewportSize() ?? { width: 0, height: 0 };
  const library = await sheet.getByRole('link', { name: 'Library' }).boundingBox();
  expect(library && library.y + library.height).toBeGreaterThan(vp.height - 80);
  expect(await smallTargets(p)).toEqual([]);
  // Another chapter opens; its square goes to its sentence, and the sheet closes.
  const row = sheet.locator('[data-row]').nth(1);
  await row.tap();
  await row.locator('..').locator('[data-square]').first().tap();
  await expect(sheet).toHaveCount(0);
  await expect(p).toHaveURL(/\/books\/spec-examples\/2$/);
});

test('How it works and the key list: taps first, keys only under "With a keyboard"', async ({
  page: p,
}) => {
  await open(p, '/preview/examples/ex01');
  const sheet = fullSheet(p);
  await closesEveryWay(p, () => fromMore(p, /^How it works/), /^How Tarkeeb works$/, more(p));

  await fromMore(p, /^How it works/);
  await settle(p);
  const headings = await sheet.locator('h3').allTextContents();
  expect(headings.indexOf('Taps')).toBeGreaterThanOrEqual(0);
  expect(headings.indexOf('Taps')).toBeLessThan(headings.indexOf('With a keyboard'));
  const keys = await keysOutsideKeyboard(p);
  expect(keys.outside).toBe(0);
  expect(keys.inside).toBeGreaterThan(0);
  await sheet.getByRole('button', { name: 'Close', exact: true }).tap();
  await expect(sheet).toHaveCount(0);

  // `?` (a keyboard on a phone): the same, as "Taps and keys".
  await tile(p, 'قَرَأَ').tap();
  await tile(p, 'قَرَأَ').focus();
  await p.keyboard.press('?');
  await expect(sheet.and(p.getByRole('dialog', { name: 'Taps and keys' }))).toBeVisible();
  await fullHeight(p, sheet);
  expect((await keysOutsideKeyboard(p)).outside).toBe(0);
  await p.goBack();
  await expect(sheet).toHaveCount(0);
});

test('the keyboard: the sheet and the focused field above it, the action bar away', async ({
  page: p,
}) => {
  await p.addInitScript(fakeKeyboard);
  await open(p, '/books/spec-examples/1');
  await tile(p, 'قَرَأَ').tap();
  await fromMore(p, /^Notes/);
  const sheet = fullSheet(p);
  await settle(p);
  const vh = p.viewportSize()?.height ?? 0;
  const kb = Math.round(vh * 0.42);
  // The last field, at the bottom of the form: tapped, then the keyboard rises.
  const field = sheet.locator('input:not([type="radio"]):not([type="checkbox"]), textarea').last();
  await field.tap();
  await expect(field).toBeFocused();
  await p.evaluate((px) => (window as unknown as KeyboardWindow).__keyboard(px), kb);
  await expect(p.locator('html[data-keyboard]')).toHaveCount(1);
  await p.waitForTimeout(100);
  const top = vh - kb;
  const box = await sheet.boundingBox();
  expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(top);
  const f = await field.boundingBox();
  expect(f && f.y + f.height).toBeLessThanOrEqual(top);
  expect(f?.y ?? -1).toBeGreaterThanOrEqual(box?.y ?? 0);
  const save = await sheet.getByRole('button', { name: 'Save to vocab bank' }).boundingBox();
  expect(save && save.y + save.height).toBeLessThanOrEqual(top);
  await expect(actionBar(p)).toHaveAttribute('data-hidden', 'true');
  // The keyboard goes: the sheet is full height again; closed, the action bar is back.
  await p.evaluate(() => (window as unknown as KeyboardWindow).__keyboard(0));
  await expect(p.locator('html[data-keyboard]')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Close the notes' }).tap();
  await expect(sheet).toHaveCount(0);
  await expect(actionBar(p)).not.toHaveAttribute('data-hidden');

  // In the label sheet, turn on Ask both to reach the role step's search.
  await open(p, '/preview/split');
  await tile(p, 'ذَهَبْ').tap();
  await p
    .getByRole('dialog', { name: 'Choose the label of ذَهَبْ' })
    .getByRole('switch', { name: 'Ask both' })
    .tap();
  await p
    .getByRole('dialog', { name: 'Choose the type of ذَهَبْ' })
    .getByRole('button', { name: 'فعل verb' })
    .tap();
  const roleStep = p
    .locator('[data-sheet-content]:not([inert])')
    .and(p.getByRole('dialog', { name: 'Choose the role of ذَهَبْ' }));
  await expect(roleStep).toBeVisible();
  await settle(p);
  const search = roleStep.getByRole('combobox');
  await search.tap();
  await p.evaluate((px) => (window as unknown as KeyboardWindow).__keyboard(px), kb);
  await p.waitForTimeout(100);
  const menuSheet = p.locator('[data-sheet]:not([data-modal])');
  const m = await menuSheet.boundingBox();
  expect(Math.round((m?.y ?? 0) + (m?.height ?? 0))).toBe(top);
  const s = await search.boundingBox();
  expect(s && s.y + s.height).toBeLessThanOrEqual(top);
  await expect(actionBar(p)).toHaveAttribute('data-hidden', 'true');
});

test('the toast: above the action bar, and under the app bar over a sheet', async ({ page: p }) => {
  await open(p, '/preview/blank');
  await more(p).tap();
  await p
    .getByRole('dialog', { name: 'More' })
    .getByRole('button', { name: /^Export/ })
    .tap();
  await p
    .getByRole('dialog', { name: 'Export' })
    .getByRole('button', { name: /^Copy text/ })
    .tap();
  const toast = p.getByRole('status').filter({ hasText: /^(Copied the text\.|Export failed)/ });
  await expect(toast).toBeVisible();
  await p.waitForTimeout(300);
  const t = await toast.boundingBox();
  const bar = await actionBar(p).boundingBox();
  if (!t || !bar) throw new Error('no toast or bar');
  expect(t.y + t.height).toBeLessThanOrEqual(bar.y - 7);
  expect(t.y + t.height).toBeGreaterThan(bar.y - 16);
  // A sheet comes up: the toast moves under the app bar, over the sheet.
  await tile(p, 'ذَهَبْتُ').tap();
  await expect(p.locator('[data-sheet]')).toBeVisible();
  await settle(p);
  const u = await toast.boundingBox();
  if (!u) throw new Error('no toast');
  expect(Math.round(u.y)).toBe(64);
  const onTop = await p.evaluate(
    ({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[data-motion="toast"]'),
    { x: u.x + u.width / 2, y: u.y + u.height / 2 },
  );
  expect(onTop).toBe(true);
});

test('on its side: the inspector docks beside the rail', async ({ page: p }) => {
  await p.setViewportSize({ width: 844, height: 390 });
  await open(p, '/preview/examples/ex01');
  await tile(p, 'قَرَأَ').tap();
  await fromMore(p, /^Inspector/);
  const sheet = fullSheet(p);
  await expect(sheet).toBeVisible();
  await settle(p);
  const box = await sheet.boundingBox();
  const rail = await actionBar(p).boundingBox();
  if (!box || !rail) throw new Error('no sheet or rail');
  expect(Math.round(box.width)).toBe(360);
  expect(Math.round(box.x + box.width)).toBe(Math.round(rail.x));
  expect(Math.round(box.y + box.height)).toBe(390);
});

// ---------------------------------------------------------------- helpers

type KeyboardWindow = Window & { __keyboard: (px: number) => void };

/** A stand-in for the phone's keyboard: the visual viewport loses `px` at the bottom. */
function fakeKeyboard() {
  const real = window.visualViewport;
  if (!real) return;
  let kb = 0;
  const fake = new EventTarget();
  for (const k of ['width', 'offsetLeft', 'offsetTop', 'pageLeft', 'pageTop', 'scale'] as const) {
    Object.defineProperty(fake, k, { get: () => real[k] });
  }
  Object.defineProperty(fake, 'height', { get: () => real.height - kb });
  const pass = (e: Event) => fake.dispatchEvent(new Event(e.type));
  real.addEventListener('resize', pass);
  real.addEventListener('scroll', pass);
  Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => fake });
  (window as unknown as KeyboardWindow).__keyboard = (px: number) => {
    kb = px;
    fake.dispatchEvent(new Event('resize'));
  };
}

/** Visible key chips outside and inside the "With a keyboard" section of the open sheet. */
function keysOutsideKeyboard(p: Page) {
  return p.evaluate(() => {
    const sheet = document.querySelector('[data-sheet][data-full]:not([inert])');
    const shown = [...(sheet?.querySelectorAll('kbd') ?? [])].filter(
      (k) => k.getClientRects().length > 0 && getComputedStyle(k).display !== 'none',
    );
    // Inside a section whose own heading is "With a keyboard" (the key list nests sections).
    const under = (k: Element) => {
      for (let el = k.parentElement; el; el = el.parentElement) {
        if (el.tagName !== 'SECTION') continue;
        const h = [...el.children].find((c) => c.tagName === 'H3');
        if (h?.textContent === 'With a keyboard') return true;
      }
      return false;
    };
    return {
      outside: shown.filter((k) => !under(k)).length,
      inside: shown.filter(under).length,
    };
  });
}

/** Visible controls smaller than 44 × 44, outside the diagram. */
function smallTargets(page: Page) {
  return page.evaluate(() => {
    const controls =
      'button, a[href], input, select, textarea, summary, [role="button"], [role="tab"], [role="option"]';
    return [...document.querySelectorAll<HTMLElement>(controls)]
      .filter((el) => !el.closest('[data-diagram-scroller], .visually-hidden, [inert]'))
      .filter((el) => el.getClientRects().length > 0)
      .filter((el) => !(el instanceof HTMLInputElement && ['radio', 'checkbox'].includes(el.type)))
      .map((el) => {
        const r = el.getBoundingClientRect();
        const name = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim();
        return { name: name.slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) };
      })
      .filter((t) => t.w < 44 || t.h < 44);
  });
}
