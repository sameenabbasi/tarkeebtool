import { expect, test } from '@playwright/test';
import { expectLabelInkInside, expectSeparatePronounRelations } from '../diagram-ink.ts';
import {
  editorBox,
  editorButton,
  expectNoPageOverflow,
  expectOutlinedControl,
  expectWordHeader,
} from '../editor-layout.ts';
import { wordQuestion } from '../word-labels.ts';
import { open } from './routes.ts';

test.use({ reducedMotion: 'reduce' });

test('320px: Arabic header and label actions fit above the scrollable choices', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, '/preview/blank');
  const word = 'ذَهَبْتُ';
  await editorButton(page.getByTestId('diagram-host'), word).tap();
  const roots = wordQuestion(page, 'type', word);
  await expectWordHeader(roots, word, 'نوع الكلمة');
  await expectOutlinedControl(editorButton(roots, 'Close'));
  await editorButton(roots, 'فعل').tap();
  const mixed = wordQuestion(page, 'label', word);
  await expect(mixed.getByRole('combobox')).not.toBeFocused();
  await expectWordHeader(mixed, word, 'فعل');
  const type = mixed.getByRole('option', { name: 'فعل ماض, word type', exact: true });
  const role = mixed.getByRole('option', { name: 'فعل, role', exact: true });
  await expect(type).toHaveCSS('background-color', 'rgb(238, 240, 239)');
  await expect(role).toHaveCSS('background-color', 'rgb(252, 239, 203)');
  for (const name of ['Back to the type', 'Close', 'Browse all', 'Skip']) {
    await expectOutlinedControl(editorButton(mixed, name));
  }
  await expectNoPageOverflow(page);
  await editorButton(mixed, 'Browse all').tap();
  await expect(editorButton(mixed, 'Show fewer')).toHaveAttribute('aria-expanded', 'true');
  await expectOutlinedControl(editorButton(mixed, 'Skip'));
  await editorButton(mixed, 'Skip').tap();
  await expect(wordQuestion(page, 'type', 'مِنَ')).toBeVisible();
});

test('320px: opt in from Settings and use the generated text above the action bar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, '/preview/examples/ex01');
  const generated = page.getByRole('region', { name: 'Generated text' });
  await expect(page.getByTestId('diagram-host')).toBeVisible();
  await expect(generated).toHaveCount(0);
  await page.getByRole('button', { name: 'More', exact: true }).tap();
  const more = page.getByRole('dialog', { name: 'More', exact: true });
  await more.getByRole('button', { name: /^Settings/ }).tap();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  const toggle = settings.getByRole('switch', { name: 'Generated text' });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await toggle.tap();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await editorButton(settings, 'Close').tap();
  await expect(generated).toBeVisible();
  const tabs = generated.getByRole('tablist');
  const bar = page.getByRole('toolbar', { name: 'Analysis tools' });
  await expect(generated.getByRole('heading', { name: 'Generated text' })).toBeVisible();
  const sarf = tabs.getByRole('tab', { name: /Sarf/ });
  await sarf.tap();
  await expect(sarf).toHaveAttribute('aria-selected', 'true');
  await expect(sarf).toBeInViewport({ ratio: 1 });
  for (const tab of await tabs.getByRole('tab').all()) {
    const box = await editorBox(tab);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await expect(bar).toBeInViewport({ ratio: 1 });
  await expectNoPageOverflow(page);
  await page.reload();
  await expect(generated.getByRole('tab')).toHaveCount(3);
});

test('picked words keep their case edges when the touch cursor moves', async ({ page }) => {
  await open(page, '/preview/examples/ex01');
  const diagram = page.getByTestId('diagram-host');
  const verb = diagram.getByRole('button', { name: /^قَرَأَ,/ });
  const subject = diagram.getByRole('button', { name: /^الطَّالِبُ,/ });
  const tools = page.getByRole('toolbar', { name: 'Analysis tools' });
  await expect(subject).toHaveCSS('border-color', 'rgb(92, 120, 214)');
  await editorButton(tools, 'Group').tap();
  await expect(editorButton(tools, 'Group')).toHaveCSS('text-decoration-line', 'underline');
  await subject.tap();
  await expect(subject).toHaveAttribute('data-cursor', '');
  await verb.tap();
  await expect(subject).not.toHaveAttribute('data-cursor');
  await expect(verb).toHaveAttribute('data-cursor', '');
  await expect(subject.locator('[data-pick-mark] svg')).toBeVisible();
  await expect(subject).toHaveCSS('border-color', 'rgb(92, 120, 214)');
  const picking = page.getByRole('toolbar', { name: 'Picking words' });
  await expect(picking.getByRole('status')).toHaveText('PICKING (2)');
  await editorButton(picking, 'Cancel').tap();
  await expect(diagram.locator('[data-pick-mark]')).toHaveCount(0);
});

test('320px: diagram labels hold the Arabic ink and relation captions do not overlap', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const diagram = page.getByTestId('diagram-host');
  await open(page, '/preview/examples/ex05');
  const subject = diagram.getByRole('button', { name: /^زَيْدٌ,/ });
  const column = subject.locator('xpath=..');
  await expectLabelInkInside(column.getByText('علم', { exact: true }));
  await expectLabelInkInside(column.getByText('مبتدأ', { exact: true }));

  await open(page, '/preview/examples/ex02');
  await page.getByRole('button', { name: 'More', exact: true }).tap();
  const more = page.getByRole('dialog', { name: 'More', exact: true });
  await more.getByRole('button', { name: /^Relations\b/ }).tap();
  await expectSeparatePronounRelations(diagram);
});

test('landscape: the label sheet leaves the action rail reachable', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page, '/preview/blank');
  const word = 'ذَهَبْتُ';
  await editorButton(page.getByTestId('diagram-host'), word).tap();
  const roots = wordQuestion(page, 'type', word);
  await editorButton(roots, 'فعل').tap();
  const mixed = wordQuestion(page, 'label', word);
  await expectWordHeader(mixed, word, 'فعل');
  const rail = page.getByRole('toolbar', { name: 'Analysis tools' });
  await expect(rail).toHaveAttribute('aria-orientation', 'vertical');
  const [dialog, bar] = await Promise.all([editorBox(mixed), editorBox(rail)]);
  expect(dialog.x + dialog.width).toBeLessThanOrEqual(bar.x + 1);
  await expectOutlinedControl(editorButton(mixed, 'Close'));
  await expectOutlinedControl(editorButton(mixed, 'Skip'));
  await expectNoPageOverflow(page);
});
