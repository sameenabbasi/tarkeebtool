import { expect, type Page, test } from '@playwright/test';

// The ṣarf pass on a desktop (docs/HANDOFF-sarf.md §2): `t`, a card under the word, rows of the
// course's pairs and the ṣīgha grid, every pick one undo step, the advance, Esc. On
// /preview/split (the sample sentence in its six parts, nothing saved), with its first two parts
// labelled through the labelling flow, which the pass never touches.
const host = (p: Page) => p.getByTestId('diagram-host');
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
/** A popover or card that is up (one playing its exit is inert). */
const live = (p: Page) => p.locator('[role="dialog"]:not([inert])');
const card = (p: Page, word: string) =>
  p
    .locator('[data-sarf-pass]:not([inert])')
    .and(p.getByRole('dialog', { name: `Word forms of ${word}` }));
const anyCard = (p: Page) => p.locator('[data-sarf-pass]');
const chip = (p: Page, word: string, ar: string) =>
  card(p, word).getByRole('button', { name: new RegExp(`^${ar},`) });
const cell = (p: Page, word: string, n: number) =>
  card(p, word).getByRole('gridcell', { name: new RegExp(`^#${n},`) });
const liveRegion = (p: Page) => p.locator('[aria-live="polite"]').last();
const pill = (p: Page) => p.getByRole('status').filter({ hasText: 'WORD FORMS' });
const focusedRole = (p: Page) =>
  p.evaluate(() => document.activeElement?.getAttribute('role') ?? document.activeElement?.tagName);

/** Ask both: ذَهَبْ gets فعل for both labels (no tense yet), and تُ gets اسم and فاعل. */
async function labelTwo(p: Page) {
  await tile(p, 'ذَهَبْ').click();
  await live(p).getByRole('switch', { name: 'Ask both' }).click();
  await live(p).getByRole('button', { name: 'فعل verb', exact: true }).click();
  await live(p).getByRole('option', { name: 'فعل', exact: true }).click();
  await expect(live(p).and(p.getByRole('dialog', { name: 'Choose the type of تُ' }))).toBeVisible();
  await live(p).getByRole('button', { name: 'اسم noun', exact: true }).click();
  await live(p).getByRole('option', { name: 'فاعل', exact: true }).click();
  await expect(live(p).and(p.getByRole('dialog', { name: 'Choose the type of مِنَ' }))).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(live(p)).toHaveCount(0);
  await expect(p.getByText('2 of 6 parts labelled')).toBeVisible();
}

test.beforeEach(async ({ page: p }) => {
  await p.goto('/preview/split');
  await expect(tile(p, 'ذَهَبْ')).toBeVisible();
  await labelTwo(p);
});

test('t on a verb: tense → ṣīgha → voice, each at once; Enter, undo, Space; progress untouched', async ({
  page: p,
}) => {
  // The cursor on the first word, then t.
  await p.keyboard.press('0');
  await expect(tile(p, 'ذَهَبْ')).toBeFocused();
  await p.keyboard.press('t');
  await expect(card(p, 'ذَهَبْ')).toBeVisible();
  await expect(card(p, 'ذَهَبْ')).toContainText('Word forms · 1 of 2');
  await expect(liveRegion(p)).toHaveText('Word forms: ذَهَبْ, 1 of 2. Tense.');
  await expect(pill(p)).toContainText('1/2');
  await expect(p.getByText('Pick its form:')).toBeVisible();
  // Nothing is chosen for the learner; focus is on the first row's first chip.
  await expect(card(p, 'ذَهَبْ').locator('[aria-pressed="true"]')).toHaveCount(0);
  await expect(chip(p, 'ذَهَبْ', 'فعل ماض')).toBeFocused();

  // 1: the past tense, recorded at once; the next row (the ṣīgha grid) takes focus.
  await p.keyboard.press('1');
  await expect(chip(p, 'ذَهَبْ', 'فعل ماض')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => focusedRole(p)).toBe('gridcell');
  // 3: #3, They (M3+): person, gender and number in one step; then the voice.
  await p.keyboard.press('3');
  await expect(cell(p, 'ذَهَبْ', 3)).toHaveAttribute('aria-selected', 'true');
  await expect(chip(p, 'ذَهَبْ', 'معروف')).toBeFocused();
  // Enter chooses the focused chip; the form row is next.
  await p.keyboard.press('Enter');
  await expect(chip(p, 'ذَهَبْ', 'معروف')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(p, 'ذَهَبْ', 'نَصَرَ يَنْصُرُ')).toBeFocused();

  // Undo inside the pass: one pick, one step; the pass stays on its word. Redo brings it back.
  await p.keyboard.press('Control+z');
  await expect(chip(p, 'ذَهَبْ', 'معروف')).toHaveAttribute('aria-pressed', 'false');
  await expect(cell(p, 'ذَهَبْ', 3)).toHaveAttribute('aria-selected', 'true');
  await expect(card(p, 'ذَهَبْ')).toBeVisible();
  await p.keyboard.press('Control+Shift+z');
  await expect(chip(p, 'ذَهَبْ', 'معروف')).toHaveAttribute('aria-pressed', 'true');

  // ↑ back to the voice; Enter on its chosen chip goes on to the next word.
  await p.keyboard.press('ArrowUp');
  await expect(chip(p, 'ذَهَبْ', 'معروف')).toBeFocused();
  await p.keyboard.press('Enter');
  await expect(liveRegion(p)).toHaveText('ذَهَبْ: 3 recorded. Next: تُ.');
  await expect(card(p, 'تُ')).toBeVisible();
  await expect(card(p, 'تُ')).toContainText('Word forms · 2 of 2');
  await expect(tile(p, 'تُ')).toHaveAttribute('aria-pressed', 'true');

  // Space skips (nothing recorded); after the last word the card goes, focus back on the tile.
  await p.keyboard.press('Space');
  await expect(liveRegion(p)).toHaveText('Word forms: done.');
  await expect(anyCard(p)).toHaveCount(0);
  await expect(tile(p, 'تُ')).toBeFocused();
  // The hint line says so, and how to start again (§2e).
  await expect(p.getByText('Word forms: done. t starts again.')).toBeVisible();
  // The pass never counts toward the sentence's progress itself; the ṣīgha's pronoun «(هُمْ)» is
  // one more part, done by its class (ضمير مستتر); its role is the learner's to give.
  await expect(p.getByText('3 of 7 parts labelled')).toBeVisible();
  await expect(p.getByText(/^Complete$/)).toHaveCount(0);
});

test('Esc stops the advance first, then the pass; the toggle; t never over the label menu', async ({
  page: p,
}) => {
  await p.keyboard.press('0');
  await p.keyboard.press('t');
  await expect(card(p, 'ذَهَبْ')).toBeVisible();
  // Space starts the advance; Esc right away stops only that (label flow rule 16b).
  await p.keyboard.press('Space');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  await expect(card(p, 'ذَهَبْ')).toBeVisible();
  // Esc again ends the pass; focus goes back to the word.
  await p.keyboard.press('Escape');
  await expect(anyCard(p)).toHaveCount(0);
  await expect(tile(p, 'ذَهَبْ')).toBeFocused();

  // The toolbar's Word forms is a toggle, pressed while the pass runs.
  const toggle = p.getByRole('button', { name: 'Word forms' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(card(p, 'ذَهَبْ')).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  // A click on another word goes there (the card glides); one with no form says so and stays.
  await tile(p, 'تُ').click();
  await expect(card(p, 'تُ')).toBeVisible();
  await tile(p, 'مِنَ').click();
  await expect(liveRegion(p)).toHaveText('مِنَ: no form to record.');
  await expect(card(p, 'تُ')).toBeVisible();
  await toggle.click();
  await expect(anyCard(p)).toHaveCount(0);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  // In the label menu, t goes into the search field instead of starting the pass.
  await tile(p, 'مِنَ').click();
  const label = live(p).and(p.getByRole('dialog', { name: 'Choose the label of مِنَ' }));
  await expect(label).toBeVisible();
  await p.keyboard.press('t');
  await expect(label.getByRole('combobox')).toHaveValue('t');
  await expect(anyCard(p)).toHaveCount(0);
  await expect(label).toBeVisible();
});

test("a noun's rows: More… numbers, Diptote brings its Cause, Other kinds… searches", async ({
  page: p,
}) => {
  await tile(p, 'تُ').click();
  await p.keyboard.press('t');
  const c = card(p, 'تُ');
  await expect(c).toBeVisible();
  await expect(c.getByRole('group', { name: /^Kind/ })).toBeVisible();
  // Number: the common five, the rest one tap away.
  await p.keyboard.press('ArrowDown');
  const number = c.getByRole('group', { name: /^Number/ });
  await expect(number.locator('[data-value]')).toHaveCount(5);
  await number.getByRole('button', { name: 'More…' }).click();
  await expect(number.getByRole('button', { name: /^اسم جمع,/ })).toBeVisible();
  // Ṣarf: Diptote (2) records it and brings the Cause row, which takes focus (S4, S5).
  await p.keyboard.press('ArrowDown');
  await expect(c.getByRole('group', { name: /^Cause/ })).toHaveCount(0);
  await p.keyboard.press('2');
  await expect(c.getByRole('group', { name: /^Cause/ })).toBeVisible();
  await expect
    .poll(() =>
      p.evaluate(() =>
        document.activeElement?.closest('[data-pass-row]')?.getAttribute('data-pass-row'),
      ),
    )
    .toBe('attr/mani_sarf');
  // Delete clears a row: back on Ṣarf, the Cause row goes.
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('Delete');
  await expect(c.getByRole('group', { name: /^Cause/ })).toHaveCount(0);
  // Other kinds…: a search, as the role menu is; Enter picks the top result.
  await c.getByRole('button', { name: 'Other kinds…' }).click();
  const search = c.getByRole('combobox', { name: 'Other kinds' });
  await expect(search).toBeFocused();
  await search.fill('proper');
  await p.keyboard.press('Enter');
  await expect(c.getByRole('button', { name: /^علم,/ })).toHaveAttribute('aria-pressed', 'true');
  // The pass changed the class, never the type or the role.
  await expect(tile(p, 'تُ')).toBeVisible();
  await expect(p.getByText('2 of 6 parts labelled')).toBeVisible();
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the walk is the same; the advance comes at once and nothing slides', async ({
    page: p,
  }) => {
    await p.keyboard.press('0');
    await p.keyboard.press('t');
    await expect(card(p, 'ذَهَبْ')).toBeVisible();
    // Only fades (100 ms), no transform: the pop is a fade under reduced motion.
    const moving = await card(p, 'ذَهَبْ').evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .map((a) => (a as CSSAnimation).animationName)
        .filter((n) => n && n !== 'fade-in'),
    );
    expect(moving).toEqual([]);
    await p.keyboard.press('Space');
    await expect(card(p, 'تُ')).toBeVisible({ timeout: 150 });
    await p.keyboard.press('Escape');
    await expect(anyCard(p)).toHaveCount(0);
  });
});

test('a verb’s ṣīgha brings its pronoun «(هُمْ)» beside it; another cell renames it; undo takes it away', async ({
  page: p,
}) => {
  await p.keyboard.press('0');
  await p.keyboard.press('t');
  await expect(card(p, 'ذَهَبْ')).toBeVisible();
  await p.keyboard.press('1'); // past tense
  await expect.poll(() => focusedRole(p)).toBe('gridcell');
  await p.keyboard.press('3'); // #3, They (M3+)
  await expect(cell(p, 'ذَهَبْ', 3)).toHaveAttribute('aria-selected', 'true');
  // The pronoun is an implied word after the verb (a dashed ghost tile), in one undo step.
  const pronoun = (text: string) =>
    host(p)
      .locator('button[data-part-id]')
      .filter({ hasText: new RegExp(`^\\(${text}\\)$`) });
  await expect(pronoun('هُمْ')).toBeVisible();
  // Another cell renames the same pronoun, never a second one.
  await p.keyboard.press('ArrowUp');
  await expect.poll(() => focusedRole(p)).toBe('gridcell');
  await p.keyboard.press('1');
  await expect(pronoun('هُوَ')).toBeVisible();
  await expect(pronoun('هُمْ')).toHaveCount(0);
  // Undo: back to #3 and its pronoun; again: no cell, no pronoun.
  await p.keyboard.press('Control+z');
  await expect(pronoun('هُمْ')).toBeVisible();
  await p.keyboard.press('Control+z');
  await expect(pronoun('هُمْ')).toHaveCount(0);
  await expect(pronoun('هُوَ')).toHaveCount(0);
});
