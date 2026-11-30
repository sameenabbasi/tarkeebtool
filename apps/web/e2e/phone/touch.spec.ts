import { type CDPSession, expect, type Page, test } from '@playwright/test';
import { tile } from './practice.ts';
import { open } from './routes.ts';

/**
 * A real finger, as near as a test gets (plan 6b): Chromium's own touch input through the DevTools
 * protocol, so the browser does what a phone's does with it: decides between a tap, a long press
 * and a scroll, applies touch-action, scrolls natively, cancels the pointer when it scrolls, and
 * fires the contextmenu a long press brings. The other phone specs dispatch pointer events, which
 * skip all of that. Chromium only.
 */

interface Finger {
  down(x: number, y: number): Promise<unknown>;
  move(x: number, y: number): Promise<unknown>;
  up(): Promise<unknown>;
  /** A press held `ms` without moving, through the gesture pipeline. */
  press(x: number, y: number, ms: number): Promise<unknown>;
  /** A swipe of the finger by (dx, dy) in 10 moves a frame apart: the browser scrolls natively
   * (touch-action, a pointercancel) unless the page stops it. */
  swipe(x: number, y: number, dx: number, dy: number): Promise<unknown>;
}

async function finger(p: Page): Promise<Finger> {
  const cdp: CDPSession = await p.context().newCDPSession(p);
  const touch = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    points: { x: number; y: number }[],
  ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  return {
    down: (x, y) => touch('touchStart', [{ x, y }]),
    move: (x, y) => touch('touchMove', [{ x, y }]),
    up: () => touch('touchEnd', []),
    press: (x, y, ms) =>
      cdp.send('Input.synthesizeTapGesture', {
        x,
        y,
        duration: ms,
        tapCount: 1,
        gestureSourceType: 'touch',
      }),
    // (Input.synthesizeScrollGesture scrolls nothing in headless Chromium; raw touches do.)
    swipe: async (x, y, dx, dy) => {
      await touch('touchStart', [{ x, y }]);
      for (let i = 1; i <= 10; i++) {
        await touch('touchMove', [{ x: x + (dx * i) / 10, y: y + (dy * i) / 10 }]);
        await p.waitForTimeout(16);
      }
      await touch('touchEnd', []);
    },
  };
}

// The diagram opens at its first word (the right end, RTL), so a finger moving right scrolls it on.
const centre = async (p: Page, word: string) => {
  const b = await tile(p, word).boundingBox();
  if (!b) throw new Error(`no tile ${word}`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const scrollLeft = (p: Page) =>
  p.locator('[data-diagram-scroller]').evaluate((el) => Math.round(el.scrollLeft));

/** Record vibrations and long-press side effects in the page. */
const watch = (p: Page) =>
  p.evaluate(() => {
    const w = window as unknown as { __vib: unknown[]; __menu: boolean[] };
    w.__vib = [];
    w.__menu = [];
    navigator.vibrate = ((pattern: VibratePattern) => {
      w.__vib.push(pattern);
      return true;
    }) as Navigator['vibrate'];
    document.addEventListener('contextmenu', (e) => w.__menu.push(e.defaultPrevented), false);
  });
const seen = (p: Page) =>
  p.evaluate(() => {
    const w = window as unknown as { __vib: unknown[]; __menu: boolean[] };
    return { vib: w.__vib, menus: w.__menu, selection: String(getSelection()) };
  });

test.beforeEach(async ({ page: p, browserName }) => {
  test.skip(browserName !== 'chromium', 'touch through the DevTools protocol: Chromium only');
  await open(p, '/preview/blank');
  await watch(p);
});

test('a real long press lifts the word, buzzes once, and starts picking; no menu, no selection', async ({
  page: p,
}) => {
  const f = await finger(p);
  const at = await centre(p, 'مِنَ');
  await f.press(at.x, at.y, 700);
  const chip = p.getByRole('toolbar', { name: 'Picking words' });
  await expect(chip).toContainText('PICKING (1)');
  await expect(tile(p, 'مِنَ')).toHaveAttribute('aria-label', /, picked$/);
  const s = await seen(p);
  expect(s.vib, 'one short buzz').toEqual([10]);
  expect(s.selection, 'no text selected').toBe('');
  // A long press may bring a contextmenu event; if it does, nothing must show for it.
  expect(
    s.menus.every((prevented) => prevented),
    'contextmenu prevented',
  ).toBe(true);
  // The release opened no label menu.
  await expect(p.locator('[data-sheet]')).toHaveCount(0);
});

test('a swipe across the words scrolls the diagram; nothing lifts, nothing is picked', async ({
  page: p,
}) => {
  const f = await finger(p);
  const at = await centre(p, 'البَيْتِ');
  const before = await scrollLeft(p);
  await f.swipe(at.x, at.y, 160, 0);
  await expect.poll(() => scrollLeft(p)).not.toBe(before);
  await expect(p.locator('[data-lifted]')).toHaveCount(0);
  await expect(p.getByRole('toolbar', { name: 'Picking words' })).toHaveCount(0);
  await expect(p.locator('[data-sheet]')).toHaveCount(0);
});

test('hold, then drag: the diagram stays still under the finger and the word follows it', async ({
  page: p,
}) => {
  const f = await finger(p);
  const at = await centre(p, 'البَيْتِ');
  const before = await scrollLeft(p);
  const pageY = await p.evaluate(() => Math.round(window.scrollY));
  await f.down(at.x, at.y);
  await p.waitForTimeout(650);
  await expect(tile(p, 'البَيْتِ')).toHaveAttribute('data-lifted', '');
  for (let i = 1; i <= 12; i++) {
    await f.move(at.x + i * 12, at.y + i * 4);
    await p.waitForTimeout(16);
  }
  // It is dragging (its ghost follows the finger); the diagram and the page did not scroll.
  await expect(p.locator('[data-testid="diagram-host"][data-dragging]')).toBeVisible();
  expect(await scrollLeft(p), 'the diagram did not scroll').toBe(before);
  expect(await p.evaluate(() => Math.round(window.scrollY)), 'the page did not scroll').toBe(pageY);
  await f.up();
  await expect(p.locator('[data-testid="diagram-host"][data-dragging]')).toHaveCount(0);
});

test('a real tap opens the sheet; a swipe on the diagram leaves it open and the cursor put', async ({
  page: p,
}) => {
  const f = await finger(p);
  await tile(p, 'مِنَ').tap();
  const menu = p
    .locator('[data-sheet-content]:not([inert])')
    .and(p.getByRole('dialog', { name: 'Choose the type of مِنَ' }));
  await expect(menu).toBeVisible();
  const other = await centre(p, 'البَيْتِ');
  await f.swipe(other.x, other.y, 120, 0);
  await p.waitForTimeout(300);
  await expect(menu).toBeVisible();
  await expect(tile(p, 'مِنَ')).toHaveAttribute('aria-pressed', 'true');
});

test('the sheet follows a finger on its handle: a short drag snaps back, a long one closes', async ({
  page: p,
}) => {
  const f = await finger(p);
  await tile(p, 'مِنَ').tap();
  const sheet = p.locator('[data-sheet]:not([data-modal])');
  await expect(sheet).toBeVisible();
  await p.waitForTimeout(400);
  const grip = p.locator('[data-sheet]:not([data-modal]) [data-sheet-drag]').first();
  const g = await grip.boundingBox();
  if (!g) throw new Error('no grip');
  const x = g.x + g.width / 2;
  const y = g.y + g.height / 2;
  // Short and slow: back where it was.
  await f.down(x, y);
  for (let i = 1; i <= 6; i++) {
    await f.move(x, y + i * 6);
    await p.waitForTimeout(40);
  }
  await f.up();
  await p.waitForTimeout(400);
  await expect(sheet).toBeVisible();
  // Long: past a third of its height, it closes.
  const h = (await sheet.boundingBox())?.height ?? 300;
  await f.down(x, y);
  for (let i = 1; i <= 12; i++) {
    await f.move(x, y + (i * h) / 20);
    await p.waitForTimeout(16);
  }
  await f.up();
  await expect(sheet).toHaveCount(0);
});

test('the ṣarf pass by finger: a swipe leaves it put, a long drag on its handle ends it', async ({
  page: p,
}) => {
  const f = await finger(p);
  await open(p, '/preview/examples/ex01');
  await p.getByRole('button', { name: 'More' }).tap();
  await p
    .getByRole('dialog', { name: 'More' })
    .getByRole('button', { name: /^Word forms/ })
    .tap();
  const pass = p
    .locator('[data-sheet-content]:not([inert])')
    .and(p.getByRole('dialog', { name: 'Word forms of قَرَأَ' }));
  await expect(pass).toBeVisible();
  await p.waitForTimeout(400);
  // A tap on a chip records it; a real swipe on the diagram leaves the pass where it is.
  const voice = pass.getByRole('button', { name: /^المعروف,/ });
  await voice.tap();
  await expect(voice).toHaveAttribute('aria-pressed', 'true');
  const other = await centre(p, 'كِتَابَ');
  await f.swipe(other.x, other.y, 120, 0);
  await p.waitForTimeout(300);
  await expect(pass).toBeVisible();
  // Past a third of the sheet's height on its handle: the pass ends with it.
  const sheet = p.locator('[data-sheet]:not([data-modal])');
  const grip = sheet.locator('[data-sheet-drag]').first();
  const g = await grip.boundingBox();
  if (!g) throw new Error('no grip');
  const x = g.x + g.width / 2;
  const y = g.y + g.height / 2;
  const h = (await sheet.boundingBox())?.height ?? 300;
  await f.down(x, y);
  for (let i = 1; i <= 12; i++) {
    await f.move(x, y + (i * h) / 20);
    await p.waitForTimeout(16);
  }
  await f.up();
  await expect(sheet).toHaveCount(0);
  await expect(p.locator('[data-sarf-pass]')).toHaveCount(0);
});
