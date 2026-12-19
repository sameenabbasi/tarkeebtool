import { expect, test } from '@playwright/test';
import { chooseEditorAction } from './editor-more.ts';
import { enableGeneratedText } from './generated-text.ts';

test("a restored form names the part in the i'rab; the tile keeps the written word", async ({
  page: p,
}) => {
  await enableGeneratedText(p);
  await p.goto('/preview/examples/ex01');
  const host = p.getByTestId('diagram-host');
  await host.locator('button[data-part-id]').filter({ hasText: /^قَرَأَ$/ }).click();
  await chooseEditorAction(p, 'Inspector');
  const field = p.getByRole('textbox', { name: 'Restored form' });
  await field.fill('قرأ');
  await field.press('Enter');
  const irab = p.getByRole('list', { name: "I'rab, word by word" });
  await expect(irab.getByRole('listitem').first()).toHaveText(/^قرأ:/);
  await expect(host.locator('button[data-part-id]').filter({ hasText: /^قَرَأَ$/ })).toHaveAttribute(
    'title',
    'Restored: قرأ',
  );
});
