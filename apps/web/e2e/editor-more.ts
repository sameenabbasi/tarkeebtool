import type { Page } from '@playwright/test';

export const editorMore = (page: Page) => page.getByRole('button', { name: 'More actions' });
export const editorActions = (page: Page) => page.getByRole('dialog', { name: 'More actions' });

export async function chooseEditorAction(
  page: Page,
  name: string,
  press: 'click' | 'tap' = 'click',
) {
  await editorMore(page)[press]();
  await editorActions(page).getByRole('button', { name, exact: true })[press]();
}
