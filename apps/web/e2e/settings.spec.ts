import { expect, type Page, test } from '@playwright/test';
import { chooseEditorAction } from './editor-more.ts';

const host = (p: Page) => p.getByTestId('diagram-host');
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });

/** ex02's Kufan reading: the verb follows its fronted fāʿil, so مؤخر can be suggested. */
async function setUp(p: Page) {
  await p.goto('/preview/examples/ex02');
  await p.getByRole('combobox', { name: 'Reading' }).selectOption({ label: 'Kufan' });
  await tile(p, 'قَامَ').click();
  await chooseEditorAction(p, 'Inspector');
}

test('suggestions are off by default; turned on, the inspector suggests مؤخر', async ({
  page: p,
}) => {
  await setUp(p);
  const inspector = p.getByRole('region', { name: 'Inspector for قَامَ' });
  await expect(inspector).toBeVisible();
  await expect(inspector.getByText('Suggested:')).toHaveCount(0);

  await p.getByRole('button', { name: 'Settings' }).click();
  const sw = p.getByRole('switch', { name: 'Suggestions' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await p.keyboard.press('Escape');
  await expect(inspector.getByText('Suggested:')).toBeVisible();

  // The setting is kept in this browser; accepting stores the qualifier.
  await setUp(p);
  await inspector.getByRole('button', { name: 'Accept' }).click();
  await expect(host(p).getByRole('button', { name: 'Role for قَامَ: فعل مؤخر' })).toBeVisible();
});

test('generated text is off by default and the browser remembers the choice', async ({
  page: p,
}) => {
  const gear = p.getByRole('button', { name: 'Settings', exact: true });
  const settings = p.getByRole('dialog', { name: 'Settings' });
  const generated = settings.getByRole('switch', { name: 'Generated text' });
  const suggestions = settings.getByRole('switch', { name: 'Suggestions' });
  const reading = p.getByRole('region', { name: 'Generated text' });
  const diagram = p.getByTestId('diagram-host');

  await p.goto('/preview/examples/ex01');
  await expect(diagram).toBeVisible();
  await expect(reading).toHaveCount(0);
  await gear.click();
  await expect(generated).toHaveAttribute('aria-checked', 'false');
  await generated.press('Space');
  await expect(generated).toHaveAttribute('aria-checked', 'true');
  await expect(suggestions).toHaveAttribute('aria-checked', 'false');
  await expect(reading).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(gear).toBeFocused();

  await p.reload();
  await expect(reading.getByRole('tab')).toHaveCount(3);
  await gear.click();
  await expect(generated).toHaveAttribute('aria-checked', 'true');
  await generated.click();
  await expect(generated).toHaveAttribute('aria-checked', 'false');
  await expect(reading).toHaveCount(0);
  await expect(diagram).toBeVisible();
  await p.reload();
  await expect(diagram).toBeVisible();
  await expect(reading).toHaveCount(0);
});

test('the info button opens a modal that Escape closes', async ({ page: p }) => {
  await p.goto('/preview/blank');
  await chooseEditorAction(p, 'How Tarkeeb works');
  const modal = p.getByRole('dialog', { name: 'How Tarkeeb works' });
  await expect(modal).toBeVisible();
  await expect(modal.getByText('مرفوع')).toBeVisible();
  await p.screenshot({ path: 'test-results/info-modal.png' });
  await p.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
});
