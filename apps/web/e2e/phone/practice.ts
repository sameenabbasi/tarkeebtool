import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The practice sentence ذَهَبْتُ مِنَ البَيْتِ إِلَى المَسْجِدِ from /preview/blank to Complete by taps
 * only (docs/HANDOFF-mobile.md §1): turn on Ask both for the full analysis, split ذَهَبْتُ by the
 * type sheet's Split (the last letter is marked, Make part goes straight on); each part's type,
 * then its role, the next part's sheet coming up by itself; Group in the action bar, two words,
 * Group them, جار ومجرور, متعلِّق (twice); then the sentence's label, جملة فعلية, جملة ابتدائية.
 * `tap` does each tap (the benchmark counts them, the timing spec times them).
 */

const host = (p: Page) => p.getByTestId('diagram-host');
export const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
/** A menu's content in the sheet, not one leaving. */
const sheet = (p: Page, name: RegExp) =>
  p.locator('[data-sheet-content]:not([inert])').and(p.getByRole('dialog', { name }));
const groupLabel = (p: Page, label: RegExp) => host(p).getByRole('button', { name: label });

const TYPE = { اسم: 'اسم noun', فعل: 'فعل verb', حرف: 'حرف particle' } as const;
export const LABELS: [string, string][] = [
  ['ذَهَبْ', 'ذَهَبْ, فعل, فعل'],
  ['تُ', 'تُ, اسم, فاعل'],
  ['مِنَ', 'مِنَ, حرف, حرف جر'],
  ['البَيْتِ', 'البَيْتِ, اسم, مجرور'],
  ['إِلَى', 'إِلَى, حرف, حرف جر'],
  ['المَسْجِدِ', 'المَسْجِدِ, اسم, مجرور'],
];

export async function practice(p: Page, tap: (l: Locator) => Promise<void>) {
  const label = async (word: string, t: keyof typeof TYPE, role: string) => {
    const typeStep = sheet(p, new RegExp(`^Choose the type of ${word}$`));
    await tap(typeStep.getByRole('button', { name: TYPE[t], exact: true }));
    const roleStep = sheet(p, new RegExp(`^Choose the role of ${word}$`));
    await tap(roleStep.getByRole('option', { name: role, exact: true }));
  };
  const bar = p.getByRole('toolbar', { name: 'Analysis tools' });
  const chip = p.getByRole('toolbar', { name: 'Picking words' });
  const group = async (a: string, b: string) => {
    await tap(bar.getByRole('button', { name: 'Group', exact: true }));
    await tap(tile(p, a));
    await tap(tile(p, b));
    await tap(chip.getByRole('button', { name: 'Group them' }));
    await tap(
      sheet(p, /^Choose the construction of the group/).getByRole('option', {
        name: 'جار ومجرور',
      }),
    );
    await tap(
      sheet(p, /^Choose the role of the group/).getByRole('option', {
        name: 'متعلِّق',
        exact: true,
      }),
    );
  };

  await expect(p.getByText('Not started')).toBeVisible();

  // Ask both stays on through the split: Make part cuts the marked تُ off and goes straight on
  // to ذَهَبْ's type.
  await tap(tile(p, 'ذَهَبْتُ'));
  await tap(sheet(p, /^Choose the label of ذَهَبْتُ$/).getByRole('switch', { name: 'Ask both' }));
  await tap(
    sheet(p, /^Choose the type of ذَهَبْتُ$/).getByRole('button', {
      name: 'Split the word into parts',
    }),
  );
  await tap(sheet(p, /^Split ذَهَبْتُ into parts$/).getByRole('button', { name: 'Make part' }));

  await label('ذَهَبْ', 'فعل', 'فعل');
  await label('تُ', 'اسم', 'فاعل');
  await label('مِنَ', 'حرف', 'حرف جر');
  await label('البَيْتِ', 'اسم', 'مجرور');
  await label('إِلَى', 'حرف', 'حرف جر');
  await label('المَسْجِدِ', 'اسم', 'مجرور');
  await expect(p.getByText('6 of 6 parts', { exact: true })).toBeVisible();

  await group('مِنَ', 'البَيْتِ');
  await group('إِلَى', 'المَسْجِدِ');
  // Nothing else needs a menu: the cursor waits on the sentence's label (its menu never opens by
  // itself), and the hint line says so in taps.
  await expect(p.getByText(/^Grouping done\? Tap the sentence’s label/)).toBeVisible();
  await tap(groupLabel(p, /^Group التركيب؟/));
  await tap(
    sheet(p, /^Choose the construction of the group ذَهَبْتُ/).getByRole('option', {
      name: 'جملة فعلية',
    }),
  );
  await tap(
    sheet(p, /^Choose the role of the group ذَهَبْتُ/).getByRole('option', {
      name: 'جملة ابتدائية',
    }),
  );

  for (const [w, name] of LABELS) await expect(tile(p, w)).toHaveAttribute('aria-label', name);
  await expect(p.getByText('Complete', { exact: true })).toBeVisible();
  await expect(groupLabel(p, /^Group جار ومجرور, متعلِّق/)).toHaveCount(2);
  await expect(groupLabel(p, /^Group جملة فعلية خبرية, جملة ابتدائية/)).toBeVisible();
}
