import type { Locator, Page } from '@playwright/test';

export type RootLabel = 'اسم' | 'فعل' | 'حرف';

type Step = 'type' | 'label' | 'class' | 'role';
export const wordQuestion = (p: Page, step: Step, word: string) =>
  p.getByRole('dialog', { name: `Choose the ${step} of ${word}`, exact: true });

export const mixedRole = (menu: Locator, role: string) =>
  menu.getByRole('option', {
    name: new RegExp(`^${role.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, role(?:,|$)`),
  });

export async function labelRole(
  p: Page,
  word: string,
  type: RootLabel,
  role: string,
  pick: (target: Locator) => Promise<void> = (target) => target.click(),
) {
  await pick(wordQuestion(p, 'type', word).getByRole('button', { name: type, exact: true }));
  await pick(mixedRole(wordQuestion(p, 'label', word), role));
  await pick(wordQuestion(p, 'class', word).getByRole('button', { name: 'Skip', exact: true }));
}
