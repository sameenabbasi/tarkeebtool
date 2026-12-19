import { expect, type Locator, test } from '@playwright/test';
import { expectLabelInkInside, expectSeparatePronounRelations } from './diagram-ink.ts';
import { chooseEditorAction } from './editor-more.ts';
import { enableGeneratedText } from './generated-text.ts';
import { wordQuestion } from './word-labels.ts';

test.use({ reducedMotion: 'reduce' });

const graphite = 'rgb(115, 120, 123)';
const wash = 'rgb(238, 240, 239)';
const paper = 'rgb(255, 249, 235)';
const raf = 'rgb(92, 120, 214)';
const jarr = 'rgb(154, 91, 176)';
const underline = (option: Locator) =>
  option.evaluate((el) => getComputedStyle(el, '::after').borderBottomStyle);

test('a typed word, a case role and a construction have distinct marks', async ({ page }) => {
  await enableGeneratedText(page);
  await page.goto('/preview/examples/ex01');
  const diagram = page.getByTestId('diagram-host');
  const object = diagram.getByRole('button', { name: /^كِتَابَ,/ });
  const objectColumn = object.locator('xpath=..');
  const type = objectColumn.getByText('اسم', { exact: true });
  const role = diagram.getByRole('button', { name: /^Role of the group .*: مفعول به$/ });
  const construction = diagram.getByRole('button', { name: /^Group مركب إضافي/ });
  await expect(type).toHaveCSS('background-color', wash);
  await expect(type).toHaveCSS('border-color', graphite);
  const roleChip = role.getByText('مفعول به', { exact: true });
  await expect(roleChip).toHaveCSS('background-color', 'rgb(250, 220, 213)');
  await expectLabelInkInside(type);
  await expectLabelInkInside(roleChip);
  await expectLabelInkInside(construction);
  await expect(construction).toHaveCSS('background-color', paper);
  await expect(construction).toHaveCSS('border-inline-start-width', '2px');
  await expect(page.getByText('Complete', { exact: true }).locator('svg')).toBeVisible();
  const irab = page.getByRole('tab', { name: /I'rab/ });
  const tarkib = page.getByRole('tab', { name: /Tarkib/ });
  await expect.poll(() => underline(irab)).toBe('solid');
  await tarkib.click();
  await expect.poll(() => underline(irab)).toBe('none');
  await expect.poll(() => underline(tarkib)).toBe('solid');
});

test('the cursor, grouping picks and a pending relation do not repaint case', async ({ page }) => {
  await page.goto('/preview/examples/ex01');
  const diagram = page.getByTestId('diagram-host');
  const subject = diagram.getByRole('button', { name: /^الطَّالِبُ,/ });
  const dependent = diagram.getByRole('button', { name: /^النَّحْوِ,/ });
  await expect(subject).toHaveCSS('border-color', raf);
  await expect(dependent).toHaveCSS('border-color', jarr);
  await page.getByRole('button', { name: 'Group', exact: true }).click();
  await subject.click();
  await dependent.click();
  await expect(subject).toHaveAttribute('data-picked', '');
  await expect(subject).not.toHaveAttribute('data-cursor');
  await expect(subject.locator('[data-pick-mark] svg')).toBeVisible();
  await expect(dependent).toHaveAttribute('data-cursor', '');
  await expect(dependent.locator('[data-pick-mark] svg')).toBeVisible();
  await expect(subject).toHaveCSS('border-color', raf);
  await expect(dependent).toHaveCSS('border-color', jarr);
  await page.keyboard.press('Escape');
  await expect(diagram.locator('[data-pick-mark]')).toHaveCount(0);

  await subject.click();
  await chooseEditorAction(page, 'Relate');
  await expect(subject.locator('[data-source-mark]')).toBeVisible();
  await expect(subject).toHaveCSS('border-color', raf);
  await expect(subject).toHaveCSS('border-style', 'solid');
  await dependent.click();
  const relations = page.getByRole('dialog', { name: /^Relation from/ });
  await relations.getByRole('combobox').fill('raabit');
  await relations.getByRole('option', { name: 'الرابط' }).click();
  await expect(diagram.locator('[data-source-mark]')).toHaveCount(0);
  await expect(diagram.getByRole('button', { name: 'Relation الرابط' })).toBeVisible();
  const arc = diagram.locator('svg path[d^="M "][d*=" C "]');
  await expect(arc).toHaveCSS('stroke', 'rgb(52, 64, 70)');
  await expect(arc).not.toHaveCSS('stroke-dasharray', 'none');
});

test('the two links to the implied pronoun have separate captions', async ({ page }) => {
  await page.goto('/preview/examples/ex02');
  await page.getByRole('button', { name: 'Relations (2)', exact: true }).click();
  await expectSeparatePronounRelations(page.getByTestId('diagram-host'));
});

test('forced colours preserve focus, the Enter target, and both recorded labels', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/preview/examples/ex05');
  const word = 'فِي';
  const tile = page.getByTestId('diagram-host').getByRole('button', { name: /^فِي,/ });
  const brackets = () => tile.evaluate((el) => getComputedStyle(el, '::before').borderTopStyle);
  await tile.click();
  await expect(tile).toHaveCSS('outline-style', 'none');
  await expect.poll(brackets).toBe('solid');
  await page.keyboard.press('Enter');
  const mixed = wordQuestion(page, 'label', word);
  const field = mixed.getByRole('combobox');
  await expect(field).toBeFocused();
  await field.fill('حرف جر');
  const role = mixed.getByRole('option', { name: /^حرف جر, role.*current$/ });
  const type = mixed.getByRole('option', { name: 'حرف جر, word type, current', exact: true });
  await expect(role.getByText('دور', { exact: true })).toBeVisible();
  await expect(type.getByText('نوع', { exact: true })).toBeVisible();
  await expect(role.locator('svg')).toBeVisible();
  await expect(type.locator('svg')).toBeVisible();
  await expect(role).toHaveAttribute('aria-selected', 'true');
  await expect(type).toHaveAttribute('aria-selected', 'false');
  await expect.poll(() => underline(role)).toBe('solid');
  await expect.poll(() => underline(type)).toBe('none');
  await page.keyboard.press('ArrowDown');
  await expect(type).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => underline(type)).toBe('solid');
  await expect(field.locator('xpath=..')).toHaveCSS('outline-style', 'solid');
  await expect(tile).toHaveAttribute('data-cursor', '');
  await expect.poll(brackets).toBe('solid');
  await page.keyboard.press('Escape');
  await expect(tile).toBeFocused();
  await expect(tile).toHaveCSS('outline-style', 'solid');
  await expect.poll(brackets).toBe('none');
});
