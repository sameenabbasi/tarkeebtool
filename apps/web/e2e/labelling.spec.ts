import { expect, type Page, test } from '@playwright/test';

// The labelling flow (docs/HANDOFF-labelling-flow.md §3, §7; v2 · A · Vim), on /preview/split:
// the sample sentence split into its six parts, nothing labelled, nothing saved.
const host = (p: Page) => p.getByTestId('diagram-host');
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
/** A popover that is open (one playing its exit is inert). */
const live = (p: Page) => p.locator('[role="dialog"]:not([inert])');
const dialog = (p: Page, step: 'type' | 'role', word: string) =>
  live(p).and(p.getByRole('dialog', { name: `Choose the ${step} of ${word}` }));
const TYPE = { اسم: 'اسم noun', فعل: 'فعل verb', حرف: 'حرف particle' } as const;
const pickType = (p: Page, t: keyof typeof TYPE) =>
  live(p).getByRole('button', { name: TYPE[t], exact: true }).click();
const pickRole = (p: Page, r: string) =>
  live(p).getByRole('option', { name: r, exact: true }).click();
const liveRegion = (p: Page) => p.locator('[aria-live="polite"]').last();

/** [part, type, role, the part that opens next] in reading order. */
const PLAN: [string, keyof typeof TYPE, string, string | null][] = [
  ['ذَهَبْ', 'فعل', 'فعل', 'تُ'],
  ['تُ', 'اسم', 'فاعل', 'مِنَ'],
  ['مِنَ', 'حرف', 'حرف جر', 'البَيْتِ'],
  ['البَيْتِ', 'اسم', 'مجرور', 'إِلَى'],
  ['إِلَى', 'حرف', 'حرف جر', 'المَسْجِدِ'],
  ['المَسْجِدِ', 'اسم', 'مجرور', null],
];

async function labelAll(p: Page) {
  await tile(p, 'ذَهَبْ').click();
  for (const [, type, role, next] of PLAN) {
    await pickType(p, type);
    await pickRole(p, role);
    // Doherty: the next part's menu is readable within 400 ms of the answer (§5e C).
    if (next) await expect(dialog(p, 'type', next)).toBeVisible({ timeout: 400 });
  }
  await expect(live(p)).toHaveCount(0);
}

test.beforeEach(async ({ page: p }) => {
  await p.goto('/preview/split');
  // A cut alone is not an analysis: nothing is labelled yet.
  await expect(p.getByText('Not started')).toBeVisible();
  await expect(p.getByText('5 words · 6 parts')).toBeVisible();
  await expect(tile(p, 'ذَهَبْ')).toBeVisible();
});

test('1 · the sentence is labelled in 13 clicks, each next part opening by itself', async ({
  page: p,
}) => {
  await labelAll(p);
  await expect(p.getByText('6 of 6 parts labelled')).toBeVisible();
  // Grouping never opens by itself; the hint line and the live region say how.
  await expect(liveRegion(p)).toContainText('All parts labelled — v to select a group, then g.');
  await expect(
    p.getByText('All parts labelled — v to select a group, then g.').first(),
  ).toBeVisible();
  // Focus is never lost: it is on the last part.
  await expect(tile(p, 'المَسْجِدِ')).toBeFocused();
});

test("2 · the i'rab grows with the labels, one line per labelled part", async ({ page: p }) => {
  await labelAll(p);
  const lines = p.getByRole('list', { name: "I'rab, word by word" }).locator('li');
  await expect(lines).toHaveCount(6);
  await expect(lines.nth(0)).toHaveText('ذَهَبْ: فعل.');
  await expect(lines.nth(1)).toHaveText('تُ: فاعل.');
  await expect(lines.nth(2)).toHaveText('مِنَ: حرف جر.');
  await expect(lines.nth(3)).toHaveText('البَيْتِ: مجرور بـ«مِنْ».');
});

test('3 · Esc closes the popover and returns focus to the part', async ({ page: p }) => {
  await tile(p, 'مِنَ').click();
  await expect(dialog(p, 'type', 'مِنَ')).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(live(p)).toHaveCount(0);
  await expect(tile(p, 'مِنَ')).toHaveAttribute('aria-label', 'مِنَ');
  await expect(tile(p, 'مِنَ')).toBeFocused();
});

test('4 · Back (or Backspace in the empty field) returns to the type step', async ({ page: p }) => {
  await tile(p, 'ذَهَبْ').click();
  await pickType(p, 'فعل');
  await expect(dialog(p, 'role', 'ذَهَبْ')).toBeVisible();
  await p.getByRole('button', { name: 'Back to the type' }).click();
  await expect(dialog(p, 'type', 'ذَهَبْ')).toBeVisible();
  await expect(tile(p, 'ذَهَبْ')).toHaveAttribute('aria-label', 'ذَهَبْ, فعل');
  await p.keyboard.press('2');
  await expect(dialog(p, 'role', 'ذَهَبْ').getByRole('combobox')).toBeFocused();
  await p.keyboard.press('Backspace');
  await expect(dialog(p, 'type', 'ذَهَبْ')).toBeVisible();
});

test('5 · a labelled part only selects; its role chip (or r) reopens the role step', async ({
  page: p,
}) => {
  await tile(p, 'ذَهَبْ').click();
  await pickType(p, 'فعل');
  await pickRole(p, 'فعل');
  await expect(dialog(p, 'type', 'تُ')).toBeVisible();
  await p.keyboard.press('Escape');
  await tile(p, 'ذَهَبْ').click();
  await expect(live(p)).toHaveCount(0);
  await expect(tile(p, 'ذَهَبْ')).toHaveAttribute('aria-pressed', 'true');
  await host(p).getByRole('button', { name: 'Role for ذَهَبْ: فعل' }).click();
  await expect(dialog(p, 'role', 'ذَهَبْ')).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(tile(p, 'ذَهَبْ')).toBeFocused();
  await p.keyboard.press('r');
  await expect(dialog(p, 'role', 'ذَهَبْ').getByRole('combobox')).toBeFocused();
});

test('6 · undo removes the role, keeps the type, closes the popover and keeps focus', async ({
  page: p,
}) => {
  await tile(p, 'ذَهَبْ').click();
  await pickType(p, 'فعل');
  await pickRole(p, 'فعل');
  await expect(dialog(p, 'type', 'تُ')).toBeVisible();
  await p.keyboard.press('Control+z');
  await expect(live(p)).toHaveCount(0);
  await expect(tile(p, 'ذَهَبْ')).toHaveAttribute('aria-label', 'ذَهَبْ, فعل');
  await expect(host(p).locator('[data-nav]:focus')).toHaveCount(1);
  // u is undo too (the type goes); Ctrl+R redoes it.
  await p.keyboard.press('u');
  await expect(tile(p, 'ذَهَبْ')).toHaveAttribute('aria-label', 'ذَهَبْ');
  await p.keyboard.press('Control+r');
  await expect(tile(p, 'ذَهَبْ')).toHaveAttribute('aria-label', 'ذَهَبْ, فعل');
});

test('7 · a click during the advance wins over the advance', async ({ page: p }) => {
  await tile(p, 'ذَهَبْ').click();
  await pickType(p, 'فعل');
  await pickRole(p, 'فعل');
  // Forced: the click must land inside the 180 ms advance, without waiting for animations to settle.
  await tile(p, 'مِنَ').click({ timeout: 150, force: true });
  await expect(dialog(p, 'type', 'مِنَ')).toBeVisible();
  await p.waitForTimeout(400);
  await expect(dialog(p, 'type', 'مِنَ')).toBeVisible();
  await expect(dialog(p, 'type', 'تُ')).toHaveCount(0);
});

test('8 · the whole sentence is labelled from the keyboard, search first', async ({ page: p }) => {
  // n puts the cursor on the first part that needs a label; Enter opens it.
  await p.keyboard.press('n');
  await expect(tile(p, 'ذَهَبْ')).toBeFocused();
  await p.keyboard.press('Enter');
  // [part, type key, a search for its role] — transliteration, English or Arabic.
  const steps: [string, string, string, RegExp][] = [
    ['ذَهَبْ', '2', 'fiil', /^فعل/],
    ['تُ', '1', "fa'il", /^فاعل/],
    ['مِنَ', '3', 'jarr', /^حرف جر/],
    ['البَيْتِ', '1', 'majroor', /^مجرور/],
    ['إِلَى', '3', 'preposition', /^حرف جر/],
    ['المَسْجِدِ', '1', 'مجرور', /^مجرور/],
  ];
  for (const [word, key, query, top] of steps) {
    await expect(dialog(p, 'type', word)).toBeVisible();
    await p.keyboard.press(key);
    const d = dialog(p, 'role', word);
    // Search first: the field has focus the moment the menu opens.
    await expect(d.getByRole('combobox')).toBeFocused();
    await p.keyboard.type(query);
    await expect(d.getByRole('option').first()).toHaveAccessibleName(top);
    await p.keyboard.press('Enter');
  }
  await expect(p.getByText('6 of 6 parts labelled')).toBeVisible();
  await expect(tile(p, 'المَسْجِدِ')).toHaveAttribute('aria-label', 'المَسْجِدِ, اسم, مجرور');
  await expect(tile(p, 'إِلَى')).toHaveAttribute('aria-label', 'إِلَى, حرف, حرف جر');
});

test('9 · reduced motion: fades only, instant close, instant advance', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await tile(p, 'ذَهَبْ').click();
  const d = dialog(p, 'type', 'ذَهَبْ');
  await expect(d).toBeVisible();
  const anim = await d.evaluate((el) => {
    const cs = getComputedStyle(el);
    return [cs.animationName, cs.animationDuration];
  });
  expect(anim).toEqual(['fade-in', '0.1s']);
  await p.keyboard.press('Escape');
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 50 });
  await tile(p, 'ذَهَبْ').click();
  await pickType(p, 'فعل');
  await pickRole(p, 'فعل');
  await expect(dialog(p, 'type', 'تُ')).toBeVisible({ timeout: 150 });
});

test('10 · screenshots of frames A, B and C', async ({ page: p }) => {
  await tile(p, 'ذَهَبْ').click();
  await p.waitForTimeout(300);
  await p.screenshot({ path: 'test-results/flow-A-type.png' });
  await pickType(p, 'فعل');
  await p.waitForTimeout(450);
  await p.screenshot({ path: 'test-results/flow-B-role.png' });
  await pickRole(p, 'فعل');
  await p.waitForTimeout(450);
  await p.screenshot({ path: 'test-results/flow-C-next.png' });
});

test('11 · search first: the highlight moves, digits pick, focus stays in the field', async ({
  page: p,
}) => {
  await tile(p, 'تُ').click();
  await p.keyboard.press('1');
  const d = dialog(p, 'role', 'تُ');
  const field = d.getByRole('combobox');
  await expect(field).toBeFocused();
  const active = () => field.getAttribute('aria-activedescendant');
  const first = await active();
  // The top result is highlighted; ↓, Ctrl+N and Ctrl+J move it, ↑ and Ctrl+K back.
  await expect(d.locator(`[id="${first}"]`)).toHaveAttribute('aria-selected', 'true');
  await p.keyboard.press('ArrowDown');
  const second = await active();
  expect(second).not.toBe(first);
  await p.keyboard.press('Control+n');
  await p.keyboard.press('Control+k');
  expect(await active()).toBe(second);
  await p.keyboard.press('ArrowUp');
  expect(await active()).toBe(first);
  await expect(field).toBeFocused();
  // A new query starts at its own top result; digits pick and are never typed.
  await p.keyboard.type('fa');
  await expect(d.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  await expect(d.getByRole('option').first().locator('kbd')).toHaveText('1');
  await p.keyboard.press('1');
  await expect(tile(p, 'تُ')).toHaveAttribute('aria-label', 'تُ, اسم, فاعل');
});

test('12 · Esc during the advance only cancels it: the part stays selected and focused', async ({
  page: p,
}) => {
  await tile(p, 'ذَهَبْ').click();
  await pickType(p, 'فعل');
  await pickRole(p, 'فعل');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  await expect(live(p)).toHaveCount(0);
  await expect(tile(p, 'ذَهَبْ')).toHaveAttribute('aria-pressed', 'true');
  await expect(tile(p, 'ذَهَبْ')).toBeFocused();
});

test('13 · type-ahead: 1 2 3 during the advance act on the part that opens next', async ({
  page: p,
}) => {
  await tile(p, 'ذَهَبْ').click();
  await pickType(p, 'فعل');
  await pickRole(p, 'فعل');
  await p.keyboard.press('1'); // inside the 180 ms advance
  await expect(dialog(p, 'role', 'تُ').getByRole('combobox')).toBeFocused();
  await expect(tile(p, 'تُ')).toHaveAttribute('aria-label', 'تُ, اسم');
  await expect(tile(p, 'ذَهَبْ')).toHaveAttribute('aria-label', 'ذَهَبْ, فعل, فعل');
});
