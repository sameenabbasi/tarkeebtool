import { expect, type Page, test } from '@playwright/test';

/**
 * The labelling-flow benchmark: build the practice sentence
 * ذَهَبْتُ مِنَ البَيْتِ إِلَى المَسْجِدِ from bare to "Complete", as building.spec.ts does: split
 * ذَهَبْتُ into ذَهَبْ + تُ; label the six parts; group مِنَ + البَيْتِ and إِلَى + المَسْجِدِ as جار ومجرور
 * with the role متعلِّق; give the root group جملة فعلية and جملة ابتدائية.
 *
 * Full analysis with Ask both: 51 keys or 32 clicks. Count every key press and every character
 * typed, or every click in the pointer test. Waiting for the screen (expect) doesn't count.
 */
const host = (p: Page) => p.getByTestId('diagram-host');
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
const open = (p: Page, name: RegExp) =>
  p.locator('[role="dialog"]:not([inert])').and(p.getByRole('dialog', { name }));
const status = (p: Page) => p.getByText('Complete', { exact: true });
const groupLabel = (p: Page, label: RegExp) => host(p).getByRole('button', { name: label });

/** A screenshot once the motion has settled (waiting is not an input). */
async function shot(p: Page, name: string) {
  await p.waitForTimeout(400);
  await p.screenshot({ path: `test-results/${name}.png` });
}

function report(name: string, count: number, unit: string) {
  console.log(`BENCHMARK ${name}: ${count} ${unit}`);
  test.info().annotations.push({ type: `benchmark: ${name}`, description: `${count} ${unit}` });
}

/** Each part's accessible name once labelled: text, class, role. */
const LABELS: [string, string][] = [
  ['ذَهَبْ', 'ذَهَبْ, فعل, فعل'],
  ['تُ', 'تُ, اسم, فاعل'],
  ['مِنَ', 'مِنَ, حرف, حرف جر'],
  ['البَيْتِ', 'البَيْتِ, اسم, مجرور'],
  ['إِلَى', 'إِلَى, حرف, حرف جر'],
  ['المَسْجِدِ', 'المَسْجِدِ, اسم, مجرور'],
];

async function assertBuilt(p: Page) {
  for (const [w, label] of LABELS) await expect(tile(p, w)).toHaveAttribute('aria-label', label);
  await expect(status(p)).toBeVisible();
  await expect(groupLabel(p, /^Group جار ومجرور, متعلِّق/)).toHaveCount(2);
  await expect(groupLabel(p, /^Group جملة فعلية خبرية, جملة ابتدائية/)).toBeVisible();
  const irab = p.getByRole('list', { name: "I'rab, word by word" }).locator('li');
  await expect(irab.first()).toHaveText('ذَهَبْ: فعل.');
}

test('keyboard only: the practice sentence to Complete', async ({ page: p }) => {
  let keys = 0;
  const press = async (...ks: string[]) => {
    for (const k of ks) {
      keys++;
      await p.keyboard.press(k);
    }
  };
  const type = async (text: string) => {
    keys += [...text].length;
    await p.keyboard.type(text);
  };
  const role = (word: string) => open(p, new RegExp(`^Choose the role of ${word}$`));
  const typeStep = (word: string) => open(p, new RegExp(`^Choose the type of ${word}$`));

  await p.goto('/preview/blank');
  await expect(p.getByText('Not started')).toBeVisible();
  await expect(tile(p, 'ذَهَبْتُ')).toBeVisible();

  // n: the cursor lands on the first word that needs a label. s splits it (the last letter is
  // preselected), Enter cuts, Esc closes, and the label menu opens on ذَهَبْ.
  await press('n');
  await expect(tile(p, 'ذَهَبْتُ')).toBeFocused();
  await press('s');
  await expect(p.getByRole('dialog', { name: 'Split ذَهَبْتُ into parts' })).toBeVisible();
  await press('Enter', 'Escape');
  await expect(open(p, /^Choose the label of ذَهَبْ$/).getByRole('combobox')).toBeFocused();
  await shot(p, 'lf-first-question');

  // + asks both: a digit for the type, a search and Enter for the role. The next part opens.
  await press('+');
  await expect(typeStep('ذَهَبْ')).toBeVisible();
  await press('2');
  await expect(role('ذَهَبْ')).toBeVisible();
  await press('Enter'); // فعل is the top role for a verb here
  await expect(typeStep('تُ')).toBeVisible();
  await press('1');
  await expect(role('تُ').getByRole('combobox')).toBeFocused();
  await type('fa');
  await expect(role('تُ').getByRole('option').first()).toHaveAccessibleName(/^فاعل/);
  await shot(p, 'lf-search');
  await press('Enter');
  await expect(typeStep('مِنَ')).toBeVisible();
  await press('3');
  await expect(role('مِنَ').getByRole('combobox')).toBeFocused();
  await type('jar');
  await press('Enter');
  await expect(typeStep('البَيْتِ')).toBeVisible();
  await press('1');
  await expect(role('البَيْتِ').getByRole('combobox')).toBeFocused();
  await type('maj');
  await press('Enter');
  // المَسْجِدِ is labelled like البَيْتِ: Esc closes إِلَى's menu and ends Ask both. w moves on,
  // . repeats the last labelling there and wraps back to إِلَى. Now 3 alone finishes the part;
  // r opens its role menu.
  await expect(typeStep('إِلَى')).toBeVisible();
  await press('Escape');
  await expect(tile(p, 'إِلَى')).toBeFocused();
  await press('w', '.');
  await expect(tile(p, 'المَسْجِدِ')).toHaveAttribute('aria-label', 'المَسْجِدِ, اسم, مجرور');
  await expect(tile(p, 'إِلَى')).toBeFocused();
  await press('3');
  await expect(tile(p, 'إِلَى')).toHaveAttribute('aria-label', 'إِلَى, حرف');
  await expect(p.getByText('6 of 6 parts labelled')).toBeVisible();
  await press('r');
  await expect(role('إِلَى').getByRole('combobox')).toBeFocused();
  await type('jar');
  await press('Enter');
  await expect(p.getByText('6 of 6 parts labelled')).toBeVisible();

  for (const [w, label] of LABELS) await expect(tile(p, w)).toHaveAttribute('aria-label', label);

  // Group إِلَى + المَسْجِدِ: from إِلَى, v selects, h extends left (the next word), g groups.
  await expect(tile(p, 'إِلَى')).toBeFocused();
  await press('v', 'h');
  await expect(p.getByRole('status').filter({ hasText: 'VISUAL' })).toContainText('(2)');
  await shot(p, 'lf-grouping');
  await press('g');
  const cx = open(p, /^Choose the construction of the group/);
  await expect(cx.getByRole('option').first()).toHaveAccessibleName('جار ومجرور');
  await press('Enter');
  await expect(open(p, /^Choose the role of the group/).getByRole('combobox')).toBeFocused();
  await type('mut');
  await press('Enter');
  // No other group needs work, and the sentence's own menu never opens by itself (grouping may
  // not be finished): the cursor waits on the sentence's label and the hint line says so.
  const sentence = groupLabel(p, /^Group التركيب؟/);
  await expect(sentence).toBeFocused();
  await expect(
    p
      .getByRole('region', { name: 'Sentence analysis' })
      .getByText(/^Grouping done\? Enter labels the sentence/),
  ).toBeVisible();
  await shot(p, 'lf-sentence-waits');

  // Group مِنَ + البَيْتِ: f shows a letter on every node; d is مِنَ.
  await press('f');
  await expect(host(p).locator('[data-hint="d"]')).toBeVisible();
  await shot(p, 'lf-hints');
  await press('d');
  await expect(tile(p, 'مِنَ')).toBeFocused();
  await press('v', 'h', 'g');
  await expect(cx.getByRole('option').first()).toHaveAccessibleName('جار ومجرور');
  await press('Enter');
  await expect(open(p, /^Choose the role of the group/).getByRole('combobox')).toBeFocused();
  await type('mut');
  await press('Enter');

  // The cursor waits on the sentence again: Enter opens its menu; the fitting construction and
  // role are on top.
  await expect(sentence).toBeFocused();
  await press('Enter');
  const root = open(p, /^Choose the construction of the group ذَهَبْتُ/);
  await expect(root.getByRole('option').first()).toHaveAccessibleName('جملة فعلية');
  await press('Enter');
  const rootRole = open(p, /^Choose the role of the group ذَهَبْتُ/);
  await expect(rootRole.getByRole('option').first()).toHaveAccessibleName('جملة ابتدائية');
  await press('Enter');

  await assertBuilt(p);
  await expect(p.locator('[aria-live="polite"]').last()).toContainText('Sentence complete.');
  await shot(p, 'lf-complete');
  report('keyboard only', keys, 'keys');
});

test('pointer only: the practice sentence to Complete', async ({ page: p }) => {
  let clicks = 0;
  const click = async (l: ReturnType<Page['locator']>) => {
    clicks++;
    await l.click();
  };
  const d = () => p.locator('[role="dialog"]:not([inert])');
  const TYPE = { اسم: 'اسم noun', فعل: 'فعل verb', حرف: 'حرف particle' } as const;
  const label = async (word: string, t: keyof typeof TYPE, r: string) => {
    await expect(open(p, new RegExp(`^Choose the type of ${word}$`))).toBeVisible();
    await click(d().getByRole('button', { name: TYPE[t], exact: true }));
    await expect(open(p, new RegExp(`^Choose the role of ${word}$`))).toBeVisible();
    await click(d().getByRole('option', { name: r, exact: true }));
  };
  const group = async (a: string, b: string) => {
    await click(p.getByRole('button', { name: 'Group', exact: true }));
    await click(tile(p, a));
    await click(tile(p, b));
    await click(p.getByRole('button', { name: 'Group them' }));
    await click(
      open(p, /^Choose the construction of the group/).getByRole('option', { name: 'جار ومجرور' }),
    );
    await click(
      open(p, /^Choose the role of the group/).getByRole('option', { name: 'متعلِّق', exact: true }),
    );
  };

  await p.goto('/preview/blank');
  await expect(p.getByText('Not started')).toBeVisible();

  // Split from the label menu. Make part cuts the preselected last letter; closing the split
  // opens the first new part's menu, where Ask both starts the full analysis.
  await click(tile(p, 'ذَهَبْتُ'));
  await click(
    open(p, /^Choose the label of ذَهَبْتُ$/).getByRole('button', { name: 'Split', exact: true }),
  );
  await click(p.getByRole('button', { name: /Make part/ }));
  await click(p.getByRole('button', { name: 'Close split' }));
  await click(open(p, /^Choose the label of ذَهَبْ$/).getByRole('switch', { name: 'Ask both' }));

  await label('ذَهَبْ', 'فعل', 'فعل');
  await label('تُ', 'اسم', 'فاعل');
  await label('مِنَ', 'حرف', 'حرف جر');
  await label('البَيْتِ', 'اسم', 'مجرور');
  await label('إِلَى', 'حرف', 'حرف جر');
  await label('المَسْجِدِ', 'اسم', 'مجرور');
  await expect(p.getByText('6 of 6 parts labelled')).toBeVisible();

  // Group (one-shot): click the parts, then Group them. Then the sentence's label (its menu
  // never opens by itself).
  await group('إِلَى', 'المَسْجِدِ');
  await group('مِنَ', 'البَيْتِ');
  await click(groupLabel(p, /^Group التركيب؟/));
  await click(
    open(p, /^Choose the construction of the group ذَهَبْتُ/).getByRole('option', {
      name: 'جملة فعلية',
    }),
  );
  await click(
    open(p, /^Choose the role of the group ذَهَبْتُ/).getByRole('option', {
      name: 'جملة ابتدائية',
    }),
  );

  await assertBuilt(p);
  report('pointer only', clicks, 'clicks');
});

/**
 * The book's way (labelling flow v3, docs/tasheel-labelling.md): one label per box, as *Tasheel
 * al-Nahw* writes the sentence: ذَهَبْ «فعل», تُ «فاعل», مِنَ and إِلَى «حرف جر» (their word type),
 * البَيْتِ and المَسْجِدِ «مجرور»; then the same groups. Clicks only.
 */
test('pointer only, the book’s way: one label per part, to Complete', async ({ page: p }) => {
  let clicks = 0;
  const click = async (l: ReturnType<Page['locator']>) => {
    clicks++;
    await l.click();
  };
  const menu = (word: string) => open(p, new RegExp(`^Choose the label of ${word}$`));
  const pick = async (word: string, name: string) => {
    await expect(menu(word)).toBeVisible();
    await click(menu(word).getByRole('option', { name, exact: true }));
  };
  const group = async (a: string, b: string) => {
    await click(p.getByRole('button', { name: 'Group', exact: true }));
    await click(tile(p, a));
    await click(tile(p, b));
    await click(p.getByRole('button', { name: 'Group them' }));
    await click(
      open(p, /^Choose the construction of the group/).getByRole('option', { name: 'جار ومجرور' }),
    );
    await click(
      open(p, /^Choose the role of the group/).getByRole('option', { name: 'متعلِّق', exact: true }),
    );
  };

  await p.goto('/preview/blank');
  await expect(p.getByText('Not started')).toBeVisible();
  await click(tile(p, 'ذَهَبْتُ'));
  await click(menu('ذَهَبْتُ').getByRole('button', { name: 'Split', exact: true }));
  await click(p.getByRole('button', { name: /Make part/ }));
  await click(p.getByRole('button', { name: 'Close split' }));

  await pick('ذَهَبْ', 'فعل, word type');
  await pick('تُ', 'فاعل, role');
  await expect(menu('مِنَ')).toBeVisible();
  // A particle's word type is one search away: «حرف جر» as a word type (not the role).
  await click(menu('مِنَ').getByRole('combobox'));
  await p.keyboard.type('حرف جر');
  await click(menu('مِنَ').getByRole('option', { name: 'حرف جر, word type', exact: true }));
  await pick('البَيْتِ', 'مجرور, role');
  await expect(menu('إِلَى')).toBeVisible();
  await click(menu('إِلَى').getByRole('combobox'));
  await p.keyboard.type('حرف جر');
  await click(menu('إِلَى').getByRole('option', { name: 'حرف جر, word type', exact: true }));
  await pick('المَسْجِدِ', 'مجرور, role');
  await expect(p.getByText('6 of 6 parts labelled')).toBeVisible();

  await group('إِلَى', 'المَسْجِدِ');
  await group('مِنَ', 'البَيْتِ');
  await click(groupLabel(p, /^Group التركيب؟/));
  await click(
    open(p, /^Choose the construction of the group ذَهَبْتُ/).getByRole('option', {
      name: 'جملة فعلية',
    }),
  );
  await click(
    open(p, /^Choose the role of the group ذَهَبْتُ/).getByRole('option', {
      name: 'جملة ابتدائية',
    }),
  );
  await expect(status(p)).toBeVisible();
  await expect(tile(p, 'مِنَ')).toHaveAttribute('aria-label', 'مِنَ, حرف جر');
  await expect(tile(p, 'تُ')).toHaveAttribute('aria-label', 'تُ, فاعل');
  report('pointer only, the book’s way', clicks, 'clicks (and 12 letters typed)');
});
