import { expect, type Page, test } from '@playwright/test';
import { smallTargets } from './checks.ts';
import { open } from './routes.ts';
import { tile } from './states.ts';

/**
 * The ṣarf pass on a phone (docs/HANDOFF-sarf.md §2a, §2f, §10): started from ⋯, its rows in the
 * shared label sheet (non-modal, the diagram still there), every control 44 × 44 and no key chips
 * on touch; a tap records at once, Next › and Skip go on with the sheet staying up, and the
 * cursor's word stays above it; ×, a drag down and the phone's Back end it. On ex01 (قَرَأَ
 * الطَّالِبُ كِتَابَ النَّحْوِ: a past-tense verb, three nouns), nothing saved.
 */
const passContent = (p: Page, word: string) =>
  p
    .locator('[data-sheet-content]:not([inert])')
    .and(p.getByRole('dialog', { name: `Word forms of ${word}` }));
const anyPass = (p: Page) => p.locator('[data-sarf-pass]');
const frame = (p: Page) => p.locator('[data-sheet]:not([data-modal])');
const actionBar = (p: Page) => p.locator('[data-action-bar]');
/** Past the sheet's 300 ms entrance and the advance's 380. */
const settle = (p: Page) => p.waitForTimeout(450);

async function startFromMore(p: Page) {
  await p.getByRole('button', { name: 'More' }).tap();
  const menu = p.getByRole('dialog', { name: 'More' });
  await expect(menu).toBeVisible();
  await menu.getByRole('button', { name: /^Word forms/ }).tap();
  await expect(passContent(p, 'قَرَأَ')).toBeVisible();
  await settle(p);
}

/** Visible key chips (none on touch, mobile §2b.3). */
const visibleKeys = (p: Page) =>
  p.evaluate(
    () =>
      [...document.querySelectorAll('kbd')].filter(
        (k) => k.getClientRects().length > 0 && getComputedStyle(k).visibility !== 'hidden',
      ).length,
  );

/** The cursor's word inside the scroller and above the sheet (§2f: "the word stays above it"). */
async function wordAboveSheet(p: Page, word: string) {
  const t = await tile(p, word).boundingBox();
  const sc = await p.locator('[data-diagram-scroller]').boundingBox();
  const sh = await frame(p).boundingBox();
  if (!t || !sc || !sh) throw new Error('no tile, scroller or sheet');
  expect(t.x, `${word} inside the scroller`).toBeGreaterThanOrEqual(sc.x - 1);
  expect(t.x + t.width).toBeLessThanOrEqual(sc.x + sc.width + 1);
  expect(t.y + t.height, `${word} above the sheet`).toBeLessThanOrEqual(sh.y + 1);
}

test.beforeEach(async ({ page: p }) => {
  await open(p, '/preview/examples/ex01');
});

test('from ⋯: a tap records at once; Next › and Skip go on in the sheet; 44 × 44, no key chips', async ({
  page: p,
}) => {
  await startFromMore(p);
  const verb = passContent(p, 'قَرَأَ');
  await expect(verb).toContainText('Word forms · 1 of 4');
  // A non-modal dialog in the label sheet, over the action bar (which slides away).
  await expect(p.getByRole('dialog', { name: 'Word forms of قَرَأَ' })).not.toHaveAttribute(
    'aria-modal',
    'true',
  );
  await expect(actionBar(p)).toHaveAttribute('data-hidden', 'true');
  await wordAboveSheet(p, 'قَرَأَ');
  // Touch: no key chips; every control fits a finger, the grid's cells too.
  expect(await visibleKeys(p)).toBe(0);
  expect(await smallTargets(p)).toEqual([]);
  // ex01 records the past tense: it shows as chosen; nothing else is.
  await expect(verb.getByRole('button', { name: /^ماضي,/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // A tap on a cell records person, gender and number; one on a chip, the voice.
  await verb.getByRole('gridcell', { name: /^#4,/ }).tap();
  await expect(verb.getByRole('gridcell', { name: /^#4,/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await verb.getByRole('button', { name: /^المجهول,/ }).tap();
  await expect(verb.getByRole('button', { name: /^المجهول,/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // A second tap on the chosen chip clears it.
  await verb.getByRole('button', { name: /^المجهول,/ }).tap();
  await expect(verb.getByRole('button', { name: /^المجهول,/ })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  // The hint line in taps.
  await expect(p.getByText('Tap its form, or Skip.')).toBeVisible();

  // Next ›: the sheet stays up, the content swaps, the cursor's word comes above it.
  await verb.getByRole('button', { name: /^Next/ }).tap();
  const noun = passContent(p, 'الطَّالِبُ');
  await expect(noun).toBeVisible();
  await expect(noun).toContainText('Word forms · 2 of 4');
  await expect(frame(p)).toHaveCount(1);
  await settle(p);
  await wordAboveSheet(p, 'الطَّالِبُ');
  expect(await smallTargets(p)).toEqual([]);
  // Skip records nothing.
  await noun.getByRole('button', { name: 'Skip' }).tap();
  await expect(passContent(p, 'كِتَابَ')).toBeVisible();
  // × ends the pass; the action bar comes back.
  await passContent(p, 'كِتَابَ').getByRole('button', { name: 'Close' }).tap();
  await expect(frame(p)).toHaveCount(0);
  await expect(anyPass(p)).toHaveCount(0);
  await expect(actionBar(p)).not.toHaveAttribute('data-hidden');
});

test('a drag down and the phone’s Back end the pass; the page stays', async ({ page: p }) => {
  await startFromMore(p);
  // A drag on the handle past a third of the sheet: the pass ends with it.
  const grip = frame(p).locator('[data-sheet-drag]').first();
  const g = await grip.boundingBox();
  const h = (await frame(p).boundingBox())?.height ?? 0;
  if (!g) throw new Error('no grip');
  const x = g.x + g.width / 2;
  const y = g.y + g.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x, y + h * 0.6, { steps: 12 });
  await p.mouse.up();
  await expect(frame(p)).toHaveCount(0);
  await expect(anyPass(p)).toHaveCount(0);

  // Again, then the phone's Back: one history entry stood for the sheet.
  await startFromMore(p);
  const url = p.url();
  await p.goBack();
  await expect(frame(p)).toHaveCount(0);
  await expect(anyPass(p)).toHaveCount(0);
  expect(p.url()).toBe(url);
  await expect(p.getByTestId('diagram-host')).toBeVisible();
});

test('after the last word the sheet goes and says so', async ({ page: p }) => {
  await startFromMore(p);
  for (const word of ['قَرَأَ', 'الطَّالِبُ', 'كِتَابَ', 'النَّحْوِ']) {
    const c = passContent(p, word);
    await expect(c).toBeVisible();
    await c.getByRole('button', { name: 'Skip' }).tap();
  }
  await expect(frame(p)).toHaveCount(0);
  await expect(p.getByText('Word forms: done.').first()).toBeVisible();
});
