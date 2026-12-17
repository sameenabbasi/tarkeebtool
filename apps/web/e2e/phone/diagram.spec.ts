import { expect, type Locator, type Page, test } from '@playwright/test';
import { open } from './routes.ts';

/**
 * The diagram at phone width (docs/mobile-plan.md phase 3, docs/HANDOFF-mobile.md §3c, §4h):
 * a sentence opens with its words on screen, the scroller follows the cursor, bracket labels stay
 * in the part of their bracket that shows, the edges fade, and the overview.
 */

const host = (p: Page) => p.getByTestId('diagram-host');
const scroller = (p: Page) => p.locator('[data-diagram-scroller]');
const frame = (p: Page) => p.locator('[data-diagram-scroller]').locator('xpath=../..');
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
const live = (p: Page) => p.locator('[role="dialog"]:not([inert])');

/** How far an element sticks out of the scroller's visible box (0 when wholly inside). */
async function outside(p: Page, el: Locator): Promise<number> {
  const [a, b] = await Promise.all([el.boundingBox(), scroller(p).boundingBox()]);
  if (!a || !b) return Number.POSITIVE_INFINITY;
  return Math.max(0, b.x - a.x, a.x + a.width - (b.x + b.width));
}

/** The cursor's node: the diagram's one Tab stop (focus may be in a menu while it is open). */
const cursor = (p: Page) => host(p).locator('[data-nav][tabindex="0"]');
const cursorOutside = (p: Page) => outside(p, cursor(p));

/** Sets the scroller's position at once (no animation) and lets a frame pass. */
async function scrollTo(p: Page, fraction: number) {
  await scroller(p).evaluate((el, f) => {
    el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) * f);
  }, fraction);
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
}

test.describe('at 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a short sentence opens with its words on screen', async ({ page: p }) => {
    // Qiṣaṣ, sentence 3: بائِع الأَصْنام (two words). Before phase 3 it showed no tiles.
    await open(p, '/books/qisas/3');
    const tiles = host(p).locator('button[data-part-id]');
    await expect(tiles).toHaveCount(2);
    // The first word (on the right) whole; the other at least partly.
    expect(await outside(p, tiles.first())).toBe(0);
    for (const t of await tiles.all()) {
      const box = await t.boundingBox();
      expect(await outside(p, t)).toBeLessThan((box?.width ?? 0) / 2);
    }
    // Every word whole: the phone's card gives the diagram its full width (phase 2).
    expect(await scroller(p).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    for (const t of await tiles.all()) expect(await outside(p, t)).toBe(0);
    // The compact geometry: 64 px tiles.
    expect((await tiles.first().boundingBox())?.height).toBe(64);
  });

  test('a longer sentence opens at its first word, on the right', async ({ page: p }) => {
    await open(p, '/preview/examples/ex01');
    // Before phase 3 only one of the four words showed; the first word is the one that must.
    await expect(tile(p, 'قَرَأَ')).toBeVisible();
    expect(await outside(p, tile(p, 'قَرَأَ'))).toBe(0);
    // It can scroll left (to the later words): that edge fades; the right one doesn't.
    const canScroll = await scroller(p).evaluate((el) => el.scrollWidth > el.clientWidth);
    if (canScroll) {
      await expect(frame(p)).toHaveAttribute('data-more-left', '');
      await expect(frame(p)).not.toHaveAttribute('data-more-right', '');
    }
  });

  test('after each advance the cursor is wholly inside the scroller', async ({ page: p }) => {
    await open(p, '/preview/split');
    // Ask both for each part's type and role. Answer by taps in the sheet: on touch the search
    // waits for a tap, so keys typed would go nowhere.
    const plan: [string, string, string][] = [
      ['ذَهَبْ', 'فعل verb', 'فعل'],
      ['تُ', 'اسم noun', 'فاعل'],
      ['مِنَ', 'حرف particle', 'حرف جر'],
      ['البَيْتِ', 'اسم noun', 'مجرور'],
      ['إِلَى', 'حرف particle', 'حرف جر'],
      ['المَسْجِدِ', 'اسم noun', 'مجرور'],
    ];
    await tile(p, 'ذَهَبْ').tap();
    await live(p)
      .and(p.getByRole('dialog', { name: 'Choose the label of ذَهَبْ' }))
      .getByRole('switch', { name: 'Ask both' })
      .tap();
    for (const [word, type, role] of plan) {
      const typeStep = live(p).and(p.getByRole('dialog', { name: `Choose the type of ${word}` }));
      await expect(typeStep).toBeVisible();
      // The scroller has followed the cursor (300 ms) before the learner answers.
      await expect(cursor(p)).toHaveText(word);
      await expect.poll(() => cursorOutside(p), { timeout: 1500 }).toBe(0);
      await typeStep.getByRole('button', { name: type, exact: true }).tap();
      const roleStep = live(p).and(p.getByRole('dialog', { name: `Choose the role of ${word}` }));
      await expect(roleStep).toBeVisible();
      await roleStep.getByRole('option', { name: role, exact: true }).tap();
    }
    await expect(live(p)).toHaveCount(0);
    // The phone's card header says it short (phase 2).
    await expect(p.getByText('6 of 6 parts', { exact: true })).toBeVisible();
    await expect.poll(() => cursorOutside(p), { timeout: 1500 }).toBe(0);
  });

  test('moving the cursor by key centres it, clamped to the ends', async ({ page: p }) => {
    await open(p, '/preview/examples/ex03');
    const first = host(p).locator('button[data-part-id]').first();
    await first.focus();
    const sc = scroller(p);
    const max = await sc.evaluate((el) => el.scrollWidth - el.clientWidth);
    test.skip(max < 50, 'ex03 fits: nothing to follow');
    // l / ← go on in reading order (to the left); every step keeps the cursor inside.
    for (let i = 0; i < 6; i++) {
      await p.keyboard.press('l');
      await expect.poll(() => cursorOutside(p), { timeout: 1500 }).toBe(0);
    }
    // $ (the last part) scrolls to the far left end.
    await p.keyboard.press('$');
    await expect.poll(() => sc.evaluate((el) => el.scrollLeft), { timeout: 1500 }).toBe(0);
  });
});

for (const width of [390, 820]) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('a construction label is on screen whenever its bracket is', async ({ page: p }) => {
      await open(p, '/preview/examples/ex03');
      const labels = host(p).locator('button[data-group-label][data-x1]');
      await expect(labels.first()).toBeVisible();
      const max = await scroller(p).evaluate((el) => el.scrollWidth - el.clientWidth);
      test.skip(max < 50, 'ex03 fits: nothing scrolls');
      let checked = 0;
      for (const f of [1, 0.75, 0.5, 0.25, 0]) {
        await scrollTo(p, f);
        const view = await scroller(p).evaluate((el) => ({
          left: el.scrollLeft,
          right: el.scrollLeft + el.clientWidth,
        }));
        for (const label of await labels.all()) {
          const x1 = Number(await label.getAttribute('data-x1'));
          const x2 = Number(await label.getAttribute('data-x2'));
          const w = (await label.boundingBox())?.width ?? 0;
          // Room enough in the part of the bracket that shows: the label, its neighbours (a role,
          // the buttons beside it) and the faded edges.
          const shows = Math.min(x2, view.right) - Math.max(x1, view.left);
          if (shows < w + 160) continue;
          checked++;
          expect(
            await outside(p, label),
            `${await label.textContent()} at ${Math.round(f * 100)}%`,
          ).toBe(0);
        }
      }
      expect(checked).toBeGreaterThan(0);
    });
  });
}

test.describe('the overview', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('scales the sentence to the width; a tap on a word zooms back to it', async ({
    page: p,
  }) => {
    await open(p, '/preview/examples/ex03');
    const toggle = p.locator('[data-overview-toggle]');
    await expect(toggle).toBeEnabled();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    // The whole drawing fits the scroller's width.
    await expect
      .poll(async () => {
        const [h, s] = await Promise.all([host(p).boundingBox(), scroller(p).boundingBox()]);
        return h && s ? Math.abs(h.width - s.width) : 999;
      })
      .toBeLessThanOrEqual(2);
    await expect(frame(p)).not.toHaveAttribute('data-more-left', '');
    // A tap on the last word: back to full size, the cursor on it, on screen.
    const last = host(p).locator('button[data-part-id]').last();
    const name = await last.textContent();
    await last.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(p.locator(':focus')).toHaveText(name ?? '');
    await expect.poll(() => cursorOutside(p), { timeout: 1500 }).toBe(0);
    // No label menu opened: the tap only zoomed back.
    await expect(live(p)).toHaveCount(0);

    // A tap between words (here on the empty paper under the third one) takes the nearest.
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const third = host(p).locator('button[data-part-id]').nth(2);
    await expect.poll(async () => ((await host(p).boundingBox())?.width ?? 999) <= 400).toBe(true);
    const [t, h] = await Promise.all([third.boundingBox(), host(p).boundingBox()]);
    if (!t || !h) throw new Error('no boxes');
    await p.mouse.click(t.x + t.width / 2, h.y + h.height - 2);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(p.locator(':focus')).toHaveText((await third.textContent()) ?? '');
    await expect.poll(() => cursorOutside(p), { timeout: 1500 }).toBe(0);
  });

  test('is off when the whole sentence already shows', async ({ page: p }) => {
    await p.setViewportSize({ width: 600, height: 844 });
    await open(p, '/books/qisas/3');
    await expect(scroller(p)).toHaveJSProperty('scrollLeft', 0);
    await expect(p.locator('[data-overview-toggle]')).toBeDisabled();
  });
});
