import { expect, type Locator, type Page, test } from '@playwright/test';
import { enableGeneratedText } from './generated-text.ts';
import { labelRole, type RootLabel, wordQuestion } from './word-labels.ts';

/**
 * Build the practice sentence ذَهَبْتُ مِنَ البَيْتِ إِلَى المَسْجِدِ from blank to Complete:
 * split, label its six parts, group the two جار ومجرور and label the sentence. Count key presses
 * (including each typed character) or clicks; waiting for the screen doesn't count.
 */
const host = (p: Page) => p.getByTestId('diagram-host');
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
const open = (p: Page, name: RegExp) => p.getByRole('dialog', { name });
const groupLabel = (p: Page, label: RegExp) => host(p).getByRole('button', { name: label });
const untypedSentence = (p: Page) => groupLabel(p, /^Group التركيب؟/);
const construction = (p: Page) => open(p, /^Choose the construction of the group/);
const groupRole = (p: Page) => open(p, /^Choose the role of the group/);
const plan: [string, RootLabel, string][] = [
  ['ذَهَبْ', 'فعل', 'فعل'],
  ['تُ', 'اسم', 'فاعل'],
  ['مِنَ', 'حرف', 'حرف جر'],
  ['البَيْتِ', 'اسم', 'مجرور'],
  ['إِلَى', 'حرف', 'حرف جر'],
  ['المَسْجِدِ', 'اسم', 'مجرور'],
];

async function shot(p: Page, name: string) {
  await p.waitForTimeout(400);
  await p.screenshot({ path: `test-results/${name}.png` });
}

function report(name: string, count: number, unit: string) {
  console.log(`BENCHMARK ${name}: ${count} ${unit}`);
  test.info().annotations.push({ type: `benchmark: ${name}`, description: `${count} ${unit}` });
}

async function assertBuilt(p: Page) {
  for (const [word, type, role] of plan) {
    await expect(tile(p, word)).toHaveAccessibleName(`${word}, ${type}, ${role}`);
  }
  await expect(p.getByText('Complete', { exact: true })).toBeVisible();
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
  const role = async (word: string, label: string, query = '') => {
    const mixed = wordQuestion(p, 'label', word);
    await expect(mixed.getByRole('combobox')).toBeFocused();
    if (query) await type(query);
    await expect(mixed.getByRole('option').first()).toHaveAccessibleName(`${label}, role`);
    await press('Enter');
    await expect(wordQuestion(p, 'class', word).getByRole('combobox')).toBeFocused();
    await press('Space');
  };
  const basic = async (word: string, key: string) => {
    await expect(
      wordQuestion(p, 'type', word).getByRole('group', { name: 'Word type' }),
    ).toBeFocused();
    await press(key);
  };
  const namePP = async () => {
    await expect(construction(p).getByRole('option').first()).toHaveAccessibleName('جار ومجرور');
    await press('Enter');
    await expect(groupRole(p).getByRole('combobox')).toBeFocused();
    await type('mut');
    await press('Enter');
  };

  await enableGeneratedText(p);
  await p.goto('/preview/blank');
  await expect(p.getByText('Not started')).toBeVisible();
  await expect(tile(p, 'ذَهَبْتُ')).toBeVisible();
  await press('n');
  await expect(tile(p, 'ذَهَبْتُ')).toBeFocused();
  await press('s');
  await expect(open(p, /^Split ذَهَبْتُ into parts$/)).toBeVisible();
  await press('Enter', 'Escape');
  await expect(wordQuestion(p, 'type', 'ذَهَبْ')).toBeVisible();
  await shot(p, 'lf-first-question');

  await basic('ذَهَبْ', '2');
  await role('ذَهَبْ', 'فعل');
  await basic('تُ', '1');
  await role('تُ', 'فاعل', 'fa');
  await basic('مِنَ', '3');
  await role('مِنَ', 'حرف جر', 'jar');
  await basic('البَيْتِ', '1');
  await role('البَيْتِ', 'مجرور', 'maj');

  // Repeat the noun's labels on المَسْجِدِ, then return to the remaining particle.
  await expect(wordQuestion(p, 'type', 'إِلَى')).toBeVisible();
  await press('Escape');
  await expect(tile(p, 'إِلَى')).toBeFocused();
  await press('w', '.');
  await expect(tile(p, 'المَسْجِدِ')).toHaveAccessibleName('المَسْجِدِ, اسم, مجرور');
  await expect(tile(p, 'إِلَى')).toBeFocused();
  await press('3');
  await role('إِلَى', 'حرف جر', 'jar');
  await expect(p.getByText('6 of 6 parts labelled')).toBeVisible();

  await expect(tile(p, 'إِلَى')).toBeFocused();
  await press('v', 'h');
  await expect(p.getByRole('status').filter({ hasText: 'VISUAL' })).toContainText('(2)');
  await shot(p, 'lf-grouping');
  await press('g');
  await namePP();
  await expect(untypedSentence(p)).toBeFocused();
  await expect(construction(p)).toHaveCount(0);

  // Jump from the sentence to مِنَ, then choose the other two members.
  await press('f');
  await expect(host(p).locator('[data-hint="d"]')).toBeVisible();
  await press('d');
  await expect(tile(p, 'مِنَ')).toBeFocused();
  await press('v', 'h', 'g');
  await namePP();

  await expect(untypedSentence(p)).toBeFocused();
  await press('Enter');
  await expect(construction(p).getByRole('option').first()).toHaveAccessibleName('جملة فعلية');
  await press('Enter');
  await expect(groupRole(p).getByRole('option').first()).toHaveAccessibleName('جملة ابتدائية');
  await press('Enter');
  await assertBuilt(p);
  await expect(p.locator('[aria-live="polite"]').last()).toContainText('Sentence complete.');
  await shot(p, 'lf-complete');
  report('keyboard only', keys, 'keys');
});

async function splitByClick(p: Page, click: (target: Locator) => Promise<void>) {
  await enableGeneratedText(p);
  await p.goto('/preview/blank');
  await expect(p.getByText('Not started')).toBeVisible();
  await click(tile(p, 'ذَهَبْتُ'));
  await click(wordQuestion(p, 'type', 'ذَهَبْتُ').getByRole('button', { name: 'Split', exact: true }));
  await click(p.getByRole('button', { name: /Make part/ }));
  await click(p.getByRole('button', { name: 'Close split' }));
}

async function groupByClick(p: Page, click: (target: Locator) => Promise<void>) {
  for (const [a, b] of [
    ['إِلَى', 'المَسْجِدِ'],
    ['مِنَ', 'البَيْتِ'],
  ] as const) {
    await click(p.getByRole('button', { name: 'Group', exact: true }));
    await click(tile(p, a));
    await click(tile(p, b));
    await click(p.getByRole('button', { name: 'Group them' }));
    await click(construction(p).getByRole('option', { name: 'جار ومجرور' }));
    await click(groupRole(p).getByRole('option', { name: 'متعلِّق', exact: true }));
  }
  await click(untypedSentence(p));
  await click(construction(p).getByRole('option', { name: 'جملة فعلية' }));
  await click(groupRole(p).getByRole('option', { name: 'جملة ابتدائية' }));
}

test('pointer only: the practice sentence to Complete', async ({ page: p }) => {
  let clicks = 0;
  const click = async (target: Locator) => {
    clicks++;
    await target.click();
  };
  await splitByClick(p, click);
  for (const [word, root, role] of plan) await labelRole(p, word, root, role, click);
  await expect(p.getByText('6 of 6 parts labelled')).toBeVisible();
  await groupByClick(p, click);
  await assertBuilt(p);
  report('pointer only', clicks, 'clicks');
});

test('pointer: precise types where the book uses them, to Complete', async ({ page: p }) => {
  let clicks = 0;
  const click = async (target: Locator) => {
    clicks++;
    await target.click();
  };
  const root = (word: string, basic: RootLabel) =>
    click(wordQuestion(p, 'type', word).getByRole('button', { name: basic, exact: true }));
  const preposition = async (word: string) => {
    await root(word, 'حرف');
    const mixed = wordQuestion(p, 'label', word);
    await click(mixed.getByRole('combobox'));
    await p.keyboard.type('حرف جر');
    await click(mixed.getByRole('option', { name: 'حرف جر, word type', exact: true }));
    await click(wordQuestion(p, 'role', word).getByRole('button', { name: 'Skip', exact: true }));
  };

  await splitByClick(p, click);
  await root('ذَهَبْ', 'فعل');
  await click(wordQuestion(p, 'label', 'ذَهَبْ').getByRole('button', { name: 'Skip', exact: true }));
  await labelRole(p, 'تُ', 'اسم', 'فاعل', click);
  await preposition('مِنَ');
  await labelRole(p, 'البَيْتِ', 'اسم', 'مجرور', click);
  await preposition('إِلَى');
  await labelRole(p, 'المَسْجِدِ', 'اسم', 'مجرور', click);

  await expect(p.getByText('6 of 6 parts labelled')).toBeVisible();
  await groupByClick(p, click);
  await expect(p.getByText('Complete', { exact: true })).toBeVisible();
  await expect(tile(p, 'مِنَ')).toHaveAccessibleName('مِنَ, حرف جر');
  await expect(tile(p, 'تُ')).toHaveAccessibleName('تُ, اسم, فاعل');
  report('pointer, including precise types', clicks, 'clicks (and 12 characters typed)');
});
