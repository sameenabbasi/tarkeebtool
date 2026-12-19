import { expect, type Page, test } from '@playwright/test';
import { enableGeneratedText } from './generated-text.ts';

// The spec's eight worked analyses (docs/tarkib-spec/examples) in the sentence card.
const host = (p: Page) => p.getByTestId('diagram-host');
const group = (p: Page, label: RegExp) => host(p).getByRole('button', { name: label });

for (const name of ['ex01', 'ex02', 'ex03', 'ex04', 'ex05', 'ex06', 'ex07', 'ex08']) {
  test(`${name} renders in the sentence card without errors`, async ({ page: p }) => {
    const errors: string[] = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await enableGeneratedText(p);
    await p.goto(`/preview/examples/${name}`);
    await expect(host(p).locator('[data-group-label]').first()).toBeVisible();
    await expect(p.getByRole('region', { name: 'Generated text' })).toBeVisible();
    await p.screenshot({ path: `test-results/example-${name}.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}

test('ex01: brackets bottom-up, both generated texts', async ({ page: p }) => {
  await enableGeneratedText(p);
  await p.goto('/preview/examples/ex01');
  await expect(group(p, /^Group مركب إضافي, مفعول به/)).toBeVisible();
  await expect(group(p, /^Group جملة فعلية خبرية/)).toBeVisible();
  await expect(p.getByText('Complete', { exact: true })).toBeVisible();
  const irab = p.getByRole('list', { name: "I'rab, word by word" });
  await expect(irab.locator('li').nth(2)).toHaveText(
    'كِتَابَ: مفعول به منصوب وعلامة نصبه الفتحة الظاهرة، وهو مضاف.',
  );
  await p.getByRole('tab', { name: /Tarkib/ }).click();
  const tarkib = p.getByRole('list', { name: 'Tarkib, bottom-up' });
  await expect(tarkib.locator('li').last()).toHaveText(
    'The فعل (Verb) along with its فاعل (Doer) and مفعول به (Object) join up to become a جملة فعلية خبرية ابتدائية (Verbal Clause).',
  );
  await p.screenshot({ path: 'test-results/example-ex01-tarkib.png', fullPage: true });
});

test('ex02: switching the reading swaps the tree; relations draw on request', async ({
  page: p,
}) => {
  await p.goto('/preview/examples/ex02');
  const reading = p.getByRole('combobox', { name: 'Reading' });
  await expect(reading).toHaveValue(/rd18/);
  await expect(group(p, /^Group جملة اسمية خبرية/)).toBeVisible();
  await reading.selectOption({ label: 'Kufan' });
  await expect(group(p, /^Group جملة اسمية خبرية/)).toHaveCount(0);
  await expect(host(p).getByRole('button', { name: 'Role for زَيْدٌ: فاعل مقدم' })).toBeVisible();
  await reading.selectOption({ label: 'Basran' });
  await expect(host(p).locator('[data-relation]')).toHaveCount(0);
  await p.getByRole('button', { name: 'Relations (2)' }).click();
  await expect(host(p).locator('[data-relation]')).toHaveCount(2);
});

test('ex03 and ex04: discontinuous groups are drawn with a gap', async ({ page: p }) => {
  for (const name of ['ex03', 'ex04']) {
    await p.goto(`/preview/examples/${name}`);
    await expect(host(p).locator('[data-group-label][aria-label$=", split"]')).toHaveCount(1);
  }
});
