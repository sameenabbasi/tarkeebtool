import { expect, type Locator, type Page } from '@playwright/test';
import { labelRole } from '../word-labels.ts';

/**
 * The practice sentence ذَهَبْتُ مِنَ البَيْتِ إِلَى المَسْجِدِ from /preview/blank to Complete by taps
 * only: split ذَهَبْتُ, then label each part with a broad type and a role (skip ṣarf).
 * Group in the action bar, two words,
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

export const LABELS: [string, string][] = [
  ['ذَهَبْ', 'ذَهَبْ, فعل, فعل'],
  ['تُ', 'تُ, اسم, فاعل'],
  ['مِنَ', 'مِنَ, حرف, حرف جر'],
  ['البَيْتِ', 'البَيْتِ, اسم, مجرور'],
  ['إِلَى', 'إِلَى, حرف, حرف جر'],
  ['المَسْجِدِ', 'المَسْجِدِ, اسم, مجرور'],
];

export async function practice(p: Page, tap: (l: Locator) => Promise<void>) {
  const bar = p.getByRole('toolbar', { name: 'Analysis tools' });
  const chip = p.getByRole('toolbar', { name: 'Picking words' });
  const group = async (a: string, b: string) => {
    await tap(bar.getByRole('button', { name: 'Group', exact: true }));
    await tap(tile(p, a));
    await tap(tile(p, b));
    await tap(chip.getByRole('button', { name: 'Group them' }));
    const pp = sheet(p, /^Choose the construction of the group/).getByRole('option', {
      name: 'جار ومجرور',
    });
    await expect(pp).toBeVisible();
    await expect(pp).not.toContainText(/[A-Za-z]/);
    await tap(pp);
    await tap(
      sheet(p, /^Choose the role of the group/).getByRole('option', {
        name: 'متعلِّق',
        exact: true,
      }),
    );
  };

  await expect(p.getByText('Not started')).toBeVisible();

  await tap(tile(p, 'ذَهَبْتُ'));
  await tap(
    sheet(p, /^Choose the type of ذَهَبْتُ$/).getByRole('button', { name: 'Split', exact: true }),
  );
  await tap(sheet(p, /^Split ذَهَبْتُ into parts$/).getByRole('button', { name: 'Make part' }));

  await labelRole(p, 'ذَهَبْ', 'فعل', 'فعل', tap);
  await labelRole(p, 'تُ', 'اسم', 'فاعل', tap);
  await labelRole(p, 'مِنَ', 'حرف', 'حرف جر', tap);
  await labelRole(p, 'البَيْتِ', 'اسم', 'مجرور', tap);
  await labelRole(p, 'إِلَى', 'حرف', 'حرف جر', tap);
  await labelRole(p, 'المَسْجِدِ', 'اسم', 'مجرور', tap);
  await expect(p.getByText('6 of 6 parts', { exact: true })).toBeVisible();

  await group('مِنَ', 'البَيْتِ');
  await group('إِلَى', 'المَسْجِدِ');
  // Open the sentence's own group directly in the diagram.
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
