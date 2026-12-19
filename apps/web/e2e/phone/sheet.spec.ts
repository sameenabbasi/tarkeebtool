import { expect, type Locator, type Page, test } from '@playwright/test';
import { labelRole, mixedRole, type RootLabel, wordQuestion } from '../word-labels.ts';
import { open } from './routes.ts';

/**
 * Labelling by touch (docs/HANDOFF-mobile.md §4, §7; phase 4): the menus as one non-modal sheet
 * over the action bar. It opens on a tap and closes with ×, a drag down and the phone's Back; no
 * key chip shows on touch; every control is at least 44 × 44 with it open; after each advance
 * the cursor's word is inside the scroller and above the sheet; split by taps; press and hold
 * starts picking; reduced motion runs no transform animation.
 */
const host = (p: Page) => p.getByTestId('diagram-host');
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
const content = (p: Page, name: RegExp) =>
  p.locator('[data-sheet-content]:not([inert])').and(p.getByRole('dialog', { name }));
const frame = (p: Page) => p.locator('[data-sheet]:not([data-modal])');
const actionBar = (p: Page) => p.locator('[data-action-bar]');
/** Past the longest move (300 ms) and the advance (180 + 200). */
const settle = (p: Page) => p.waitForTimeout(450);

/** Visible controls (menu options included) smaller than 44 × 44, outside the diagram. */
function smallTargets(page: Page) {
  return page.evaluate(() => {
    const controls =
      'button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="option"]';
    return [...document.querySelectorAll<HTMLElement>(controls)]
      .filter((el) => !el.closest('[data-diagram-scroller], .visually-hidden, [inert]'))
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => {
        const r = el.getBoundingClientRect();
        const name = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim();
        return { name: name.slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) };
      })
      .filter((t) => t.w < 44 || t.h < 44);
  });
}

/** Visible key chips (none on touch, mobile §2b.3). */
const visibleKeys = (page: Page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll('kbd')].filter(
        (k) => k.getClientRects().length > 0 && getComputedStyle(k).visibility !== 'hidden',
      ).length,
  );

/** The cursor's tile: inside the diagram's scroller, and above the sheet's top edge. */
async function cursorInView(p: Page, word: string) {
  const t = await tile(p, word).boundingBox();
  const sc = await p.locator('[data-diagram-scroller]').boundingBox();
  const sh = await frame(p).boundingBox();
  if (!t || !sc) throw new Error('no tile or scroller');
  expect(t.x, `${word} starts inside the scroller`).toBeGreaterThanOrEqual(sc.x - 1);
  expect(t.x + t.width, `${word} ends inside the scroller`).toBeLessThanOrEqual(
    sc.x + sc.width + 1,
  );
  if (sh) expect(t.y + t.height, `${word} is above the sheet`).toBeLessThanOrEqual(sh.y + 1);
}

test('the screen is a touch screen (the touch rules apply)', async ({ page }) => {
  await open(page, '/preview/blank');
  expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
});

test('a tap opens the sheet; ×, a drag down and Back close it', async ({ page: p }) => {
  await open(p, '/preview/blank');
  const labelStep = content(p, /^Choose the type of ذَهَبْتُ$/);

  // A tap: the sheet rises over the action bar, which slides away (§2a.7).
  await tile(p, 'ذَهَبْتُ').tap();
  await expect(labelStep).toBeVisible();
  await expect(actionBar(p)).toHaveAttribute('data-hidden', 'true');
  // At the bottom of the screen, full width, once it has slid up.
  await settle(p);
  const box = await frame(p).boundingBox();
  const vp = p.viewportSize() ?? { width: 0, height: 0 };
  expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(vp.height);
  expect(Math.round(box?.width ?? 0)).toBe(vp.width);
  // ×
  await labelStep.getByRole('button', { name: 'Close' }).tap();
  await expect(frame(p)).toHaveCount(0);
  await expect(actionBar(p)).not.toHaveAttribute('data-hidden');

  // A short drag snaps back; past a third of its height it closes.
  await tile(p, 'ذَهَبْتُ').tap();
  await expect(labelStep).toBeVisible();
  await settle(p);
  const grip = frame(p).locator('[data-sheet-drag]').first();
  const g = await grip.boundingBox();
  const h = (await frame(p).boundingBox())?.height ?? 0;
  if (!g) throw new Error('no grip');
  const x = g.x + g.width / 2;
  const y = g.y + g.height / 2;
  // Slowly (no flick): 24 px, well under a third, snaps back.
  await p.mouse.move(x, y);
  await p.mouse.down();
  for (let dy = 4; dy <= 24; dy += 4) {
    await p.mouse.move(x, y + dy);
    await p.waitForTimeout(40);
  }
  await p.waitForTimeout(40);
  await p.mouse.up();
  await settle(p);
  await expect(labelStep).toBeVisible();
  expect(Math.round((await frame(p).boundingBox())?.height ?? 0)).toBe(Math.round(h));
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x, y + h * 0.6, { steps: 12 });
  await p.mouse.up();
  await expect(frame(p)).toHaveCount(0);

  // The phone's Back closes it like Esc, and the page stays.
  await tile(p, 'ذَهَبْتُ').tap();
  await expect(labelStep).toBeVisible();
  const url = p.url();
  await p.goBack();
  await expect(frame(p)).toHaveCount(0);
  expect(p.url()).toBe(url);
  await expect(host(p)).toBeVisible();
  // Closing it with × leaves no extra page in history: Back now leaves the page as it should.
  await tile(p, 'ذَهَبْتُ').tap();
  await expect(labelStep).toBeVisible();
  await labelStep.getByRole('button', { name: 'Close' }).tap();
  await expect(frame(p)).toHaveCount(0);
  await p.waitForTimeout(200);
  expect(
    await p.evaluate(() => (history.state as Record<string, unknown> | null)?.tarkeebSheet),
  ).toBeFalsy();
});

test('touch: no key chips, the search waits for a tap, every control is 44 × 44', async ({
  page: p,
}) => {
  await open(p, '/preview/blank');
  expect(await visibleKeys(p)).toBe(0);

  await tile(p, 'ذَهَبْتُ').tap();
  const typeStep = wordQuestion(p, 'type', 'ذَهَبْتُ');
  await expect(typeStep.getByRole('group', { name: 'Word type' }).getByRole('button')).toHaveCount(
    3,
  );
  await expect(typeStep.getByRole('button', { name: 'Leave out' })).toBeInViewport();
  expect(await smallTargets(p)).toEqual([]);
  await typeStep.getByRole('button', { name: 'فعل', exact: true }).tap();
  const label = wordQuestion(p, 'label', 'ذَهَبْتُ');
  await expect(label.getByRole('group', { name: 'الإعراب', exact: true })).toBeVisible();
  await expect(label.getByRole('group', { name: 'الصرف', exact: true })).toBeVisible();
  await expect(label.getByRole('button', { name: 'Browse all', exact: true })).toBeInViewport();
  await expect(label.getByRole('button', { name: 'Skip', exact: true })).toBeInViewport();
  const field = label.getByRole('combobox');
  await expect(field).not.toBeFocused();
  expect(await visibleKeys(p)).toBe(0);
  expect(await smallTargets(p)).toEqual([]);
  expect(
    await field.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize)),
  ).toBeGreaterThanOrEqual(16);
  await field.tap();
  await expect(field).toBeFocused();
  await field.fill('fi');
  await expect(label.getByRole('option').first()).toHaveAccessibleName(/^فعل/);
  await label.getByRole('button', { name: 'Back to the type' }).tap();
  await typeStep.getByRole('button', { name: 'Split', exact: true }).tap();
  await expect(content(p, /^Split ذَهَبْتُ into parts$/)).toBeVisible();
  await settle(p);
  expect(await visibleKeys(p)).toBe(0);
  expect(await smallTargets(p)).toEqual([]);
});

test('split by taps: the first letter, then the last; Make part goes straight on', async ({
  page: p,
}) => {
  await open(p, '/preview/blank');
  await tile(p, 'ذَهَبْتُ').tap();
  await content(p, /^Choose the type of ذَهَبْتُ$/)
    .getByRole('button', { name: 'Split', exact: true })
    .tap();
  const split = content(p, /^Split ذَهَبْتُ into parts$/);
  const keys = split.locator('button[aria-pressed]');
  await expect(keys).toHaveCount(4);
  // ذَ هَ بْ تُ: tap the first letter (ذَ), then the last of the part (بْ).
  await keys.nth(0).tap();
  await expect(split).toContainText('1 letter');
  await keys.nth(2).tap();
  await expect(split).toContainText('3 letters');
  await expect(keys.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(keys.nth(3)).toHaveAttribute('aria-pressed', 'false');
  // A third tap starts again: one letter, and the next tap makes the range from it.
  await keys.nth(3).tap();
  await expect(split).toContainText('1 letter');
  await keys.nth(0).tap();
  await expect(split).toContainText('4 letters');
  await keys.nth(0).tap();
  await expect(split).toContainText('1 letter');
  await keys.nth(2).tap();
  await expect(split).toContainText('3 letters');
  await split.getByRole('button', { name: 'Make part' }).tap();
  // Make part opens the type of the first cut, with Split on a multi-letter part but not on تُ.
  const first = wordQuestion(p, 'type', 'ذَهَبْ');
  await expect(first.getByRole('button', { name: 'Split', exact: true })).toBeVisible();
  await tile(p, 'تُ').tap();
  const second = wordQuestion(p, 'type', 'تُ');
  await expect(second).toBeVisible();
  await expect(second.getByRole('button', { name: 'Split', exact: true })).toHaveCount(0);
});

test('type-first on touch: either label can come next, and each follow-up has Skip', async ({
  page: p,
}) => {
  await open(p, '/preview/split');
  await tile(p, 'ذَهَبْ').tap();
  await wordQuestion(p, 'type', 'ذَهَبْ').getByRole('button', { name: 'فعل', exact: true }).tap();
  await wordQuestion(p, 'label', 'ذَهَبْ')
    .getByRole('option', { name: 'فعل ماض, word type', exact: true })
    .tap();
  const roles = wordQuestion(p, 'role', 'ذَهَبْ');
  await expect(roles.getByRole('group', { name: 'الصرف' })).toHaveCount(0);
  await expect(roles.getByRole('button', { name: 'Skip', exact: true })).toBeInViewport();
  await roles.getByRole('button', { name: 'Skip', exact: true }).tap();
  await expect(tile(p, 'ذَهَبْ')).toHaveAccessibleName('ذَهَبْ, فعل ماض');
  await labelRole(p, 'تُ', 'اسم', 'فاعل', (target) => target.tap());
  await expect(tile(p, 'تُ')).toHaveAccessibleName('تُ, اسم, فاعل');
  await wordQuestion(p, 'type', 'مِنَ').getByRole('button', { name: 'Leave out' }).tap();
  await expect(tile(p, 'مِنَ')).toHaveAccessibleName('مِنَ, left out');
  await expect(wordQuestion(p, 'type', 'البَيْتِ')).toBeVisible();
  await expect(p.getByText('3 of 6 parts', { exact: true })).toBeVisible();
});

test('the advance swaps the sheet in place; the cursor stays above it', async ({ page: p }) => {
  await open(p, '/preview/split');
  const words: [string, RootLabel, string][] = [
    ['ذَهَبْ', 'فعل', 'فعل'],
    ['تُ', 'اسم', 'فاعل'],
    ['مِنَ', 'حرف', 'حرف جر'],
    ['البَيْتِ', 'اسم', 'مجرور'],
    ['إِلَى', 'حرف', 'حرف جر'],
    ['المَسْجِدِ', 'اسم', 'مجرور'],
  ];
  await tile(p, 'ذَهَبْ').tap();
  const sheetEl = await frame(p).elementHandle();
  for (const [i, [w, t, r]] of words.entries()) {
    const typeStep = content(p, new RegExp(`^Choose the type of ${w}$`));
    await expect(typeStep).toBeVisible();
    await settle(p);
    await cursorInView(p, w);
    await typeStep.getByRole('button', { name: t, exact: true }).tap();
    const mixed = wordQuestion(p, 'label', w);
    await expect(mixed).toBeVisible();
    await settle(p);
    await cursorInView(p, w);
    await mixedRole(mixed, r).tap();
    await wordQuestion(p, 'class', w).getByRole('button', { name: 'Skip', exact: true }).tap();
    if (i < words.length - 1) {
      // The same sheet (it never closed between parts), and the action bar stays away.
      await expect(actionBar(p)).toHaveAttribute('data-hidden', 'true');
      expect(await frame(p).evaluate((el, h) => el === h, sheetEl)).toBe(true);
    }
  }
  // Nothing left to label: the sheet goes down and the action bar comes back.
  await expect(frame(p)).toHaveCount(0);
  await expect(actionBar(p)).not.toHaveAttribute('data-hidden');
  await expect(p.getByText(/Sentence group not named|Grouping done\?/)).toHaveCount(0);
});

test('review a covered label and resume the exact optional question and query', async ({
  page: p,
}) => {
  await open(p, '/preview/split');
  await tile(p, 'ذَهَبْ').tap();
  await labelRole(p, 'ذَهَبْ', 'فعل', 'فعل', (target) => target.tap());
  await wordQuestion(p, 'type', 'تُ').getByRole('button', { name: 'اسم', exact: true }).tap();
  await mixedRole(wordQuestion(p, 'label', 'تُ'), 'فاعل').tap();
  const pending = wordQuestion(p, 'class', 'تُ');
  await pending.getByRole('combobox').fill('pronoun');
  await pending.getByRole('button', { name: 'Review labels', exact: true }).tap();
  await content(p, /^Review labels$/)
    .getByRole('button', { name: /^ذَهَبْ/ })
    .tap();
  const edit = wordQuestion(p, 'label', 'ذَهَبْ');
  await edit.getByRole('option', { name: 'فعل ماض, word type', exact: true }).tap();
  await expect(tile(p, 'ذَهَبْ')).toHaveAccessibleName('ذَهَبْ, فعل ماض, فعل');
  await wordQuestion(p, 'role', 'ذَهَبْ').getByRole('button', { name: 'Resume labelling' }).tap();
  await expect(pending.getByRole('combobox')).toHaveValue('pronoun');
  await pending.getByRole('button', { name: 'Skip', exact: true }).tap();
  await expect(wordQuestion(p, 'type', 'مِنَ')).toBeVisible();
});

test.describe('picking without motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('tap a visible tile near the scroller edge without losing the pick to cursor follow', async ({
    page: p,
  }) => {
    await open(p, '/preview/split');
    await p
      .getByRole('toolbar', { name: 'Analysis tools' })
      .getByRole('button', {
        name: 'Group',
        exact: true,
      })
      .tap();
    const picks = p.getByRole('toolbar', { name: 'Picking words' });
    const word = tile(p, 'البَيْتِ');
    // Pan the tile just inside the left edge. Following its focus would move it away from
    // these coordinates before the browser's touch-generated click reached it.
    await word.evaluate((el) => {
      const sc = el.closest<HTMLElement>('[data-diagram-scroller]');
      if (!sc) throw new Error('No diagram scroller');
      const r = el.getBoundingClientRect();
      sc.scrollLeft += r.left + r.width / 2 - sc.getBoundingClientRect().left - 32;
    });
    const at = await word.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      return { x, y, hit: el.contains(document.elementFromPoint(x, y)) };
    });
    expect(at.hit).toBe(true);
    await p.touchscreen.tap(at.x, at.y);
    await expect(picks).toContainText('PICKING (1)');
    await expect(word).toHaveAccessibleName(/, picked$/);
  });
});

test('the branch marker opens the alternatives within reach on a phone', async ({ page: p }) => {
  await open(p, '/preview/examples/ex05');
  await host(p).getByRole('button', { name: 'Alternative analyses' }).tap();
  const head = p.getByRole('heading', { name: 'Alternatives (وجوه)' });
  await expect(head).toBeInViewport();
  await expect(p.getByRole('button', { name: /Add another analysis/ })).toBeInViewport();
});

test('the advance: the next content in 180 ms, faded in by 380 (timeline M1)', async ({
  page: p,
}, info) => {
  await open(p, '/preview/split');
  await tile(p, 'ذَهَبْ').tap();
  await wordQuestion(p, 'type', 'ذَهَبْ').getByRole('button', { name: 'فعل', exact: true }).tap();
  await mixedRole(wordQuestion(p, 'label', 'ذَهَبْ'), 'فعل').tap();
  const skip = wordQuestion(p, 'class', 'ذَهَبْ').getByRole('button', { name: 'Skip', exact: true });
  await expect(skip).toBeVisible();
  // In the page: from Skip to the next part's content arriving and its fade-in
  // finishing.
  const timing = p.evaluate(
    () =>
      new Promise<{ arrive: number; settled: number; fade: number }>((resolve) => {
        let t0 = 0;
        document.addEventListener(
          'click',
          () => {
            t0 = performance.now();
          },
          { capture: true, once: true },
        );
        const seen = () =>
          document.querySelector<HTMLElement>(
            '[data-sheet-content][data-state="enter"][aria-label="Choose the type of تُ"]',
          );
        const mo = new MutationObserver(() => {
          const el = seen();
          if (!el || !t0) return;
          mo.disconnect();
          const arrive = performance.now() - t0;
          const animations = el.getAnimations();
          // How long the content's own entrance runs (its fade-in), as the stylesheet sets it.
          const fade = Math.max(
            0,
            ...animations.map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0)),
          );
          Promise.all(animations.map((a) => a.finished)).then(() =>
            resolve({ arrive, fade, settled: performance.now() - t0 }),
          );
        });
        mo.observe(document.body, { subtree: true, childList: true, attributes: true });
      }),
  );
  await skip.tap();
  const { arrive, fade, settled } = await timing;
  const line = `next content at ${Math.round(arrive)} ms, its fade ${Math.round(fade)} ms, seen settled at ${Math.round(settled)} ms`;
  info.annotations.push({ type: 'advance in the sheet', description: line });
  console.log(`ADVANCE (${info.project.name}): ${line}`);
  // Designed: the next content at 180 (exit 100 + pause 80), faded in over 200: 380 < 400. The
  // test's own clock adds a frame or two to the arrival; the fade is the stylesheet's.
  expect(arrive).toBeLessThan(250);
  expect(fade).toBe(200);
  expect(arrive + fade).toBeLessThan(450);
});

test('press and hold lifts a word; letting go starts picking; taps add', async ({ page: p }) => {
  await open(p, '/preview/blank');
  const hold = async (l: Locator) => {
    const b = await l.boundingBox();
    if (!b) throw new Error('no box');
    const at = { clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 };
    const init = { pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0, ...at };
    await l.dispatchEvent('pointerdown', init);
    await p.waitForTimeout(600);
    await expect(l).toHaveAttribute('data-lifted', '');
    await l.dispatchEvent('pointerup', init);
  };
  await hold(tile(p, 'مِنَ'));
  await expect(tile(p, 'مِنَ')).not.toHaveAttribute('data-lifted');
  const chip = p.getByRole('toolbar', { name: 'Picking words' });
  await expect(chip).toContainText('PICKING (1)');
  await expect(tile(p, 'مِنَ')).toHaveAttribute('aria-label', /, picked$/);
  // No menu opened from the hold.
  await expect(frame(p)).toHaveCount(0);
  await expect(p.getByText('Tap the words that go together.')).toBeVisible();
  await tile(p, 'البَيْتِ').tap();
  await expect(chip).toContainText('PICKING (2)');
  await expect(p.getByText('Tap Group them, or tap more words.')).toBeVisible();
  // A tap toggles a picked word off again.
  await tile(p, 'البَيْتِ').tap();
  await expect(chip).toContainText('PICKING (1)');
  await chip.getByRole('button', { name: 'Cancel' }).tap();
  await expect(chip).toHaveCount(0);

  // A finger that moves before the hold scrolls: nothing lifts, nothing is picked.
  const b = await tile(p, 'مِنَ').boundingBox();
  if (!b) throw new Error('no box');
  const at = { pointerType: 'touch', pointerId: 8, isPrimary: true, button: 0 };
  await tile(p, 'مِنَ').dispatchEvent('pointerdown', { ...at, clientX: b.x + 4, clientY: b.y + 4 });
  await tile(p, 'مِنَ').dispatchEvent('pointermove', { ...at, clientX: b.x + 40, clientY: b.y + 4 });
  await p.waitForTimeout(600);
  await expect(tile(p, 'مِنَ')).not.toHaveAttribute('data-lifted');
  await tile(p, 'مِنَ').dispatchEvent('pointercancel', at);
  await expect(chip).toHaveCount(0);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the sheet and the advance run no transform animation', async ({ page: p }) => {
    await open(p, '/preview/split');
    // Record every animation that moves something, from now on.
    await p.evaluate(() => {
      const seen = new Set<string>();
      (window as unknown as { __moves: Set<string> }).__moves = seen;
      const look = () => {
        for (const a of document.getAnimations()) {
          const effect = a.effect as KeyframeEffect | null;
          const frames = effect?.getKeyframes?.() ?? [];
          const moves = frames.some((f) => 'transform' in f || 'translate' in f || 'scale' in f);
          if (moves) seen.add((a as CSSAnimation).animationName ?? a.id ?? 'transition');
        }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await tile(p, 'ذَهَبْ').tap();
    await labelRole(p, 'ذَهَبْ', 'فعل', 'فعل', (target) => target.tap());
    await labelRole(p, 'تُ', 'اسم', 'فاعل', (target) => target.tap());
    await expect(content(p, /^Choose the type of مِنَ$/)).toBeVisible();
    await content(p, /^Choose the type of مِنَ$/)
      .getByRole('button', { name: 'Close' })
      .tap();
    await expect(frame(p)).toHaveCount(0);
    const moves = await p.evaluate(() => [
      ...(window as unknown as { __moves: Set<string> }).__moves,
    ]);
    expect(moves).toEqual([]);
  });
});
