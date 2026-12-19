import { expect, test } from '@playwright/test';
import {
  editorBox,
  editorButton,
  expectNoPageOverflow,
  expectOutlinedControl,
  expectWordHeader,
} from './editor-layout.ts';
import { editorActions, editorMore } from './editor-more.ts';
import { enableGeneratedText } from './generated-text.ts';
import { mixedRole, wordQuestion } from './word-labels.ts';

test.use({ reducedMotion: 'reduce' });

test('the wide editor keeps navigation and tools in one row above the diagram', async ({
  page,
}) => {
  await enableGeneratedText(page);
  await page.goto('/books/spec-examples/1');
  const banner = page.getByRole('banner');
  const nav = banner.getByRole('navigation', { name: 'Sentences' });
  const tools = banner.getByRole('toolbar', { name: 'Analysis tools' });
  const shortcuts = banner.getByRole('navigation', { name: 'Workspace shortcuts' });
  const stage = page.getByRole('region', { name: 'Sentence analysis' });
  const diagram = stage.getByTestId('diagram-host');
  const generated = stage.getByRole('region', { name: 'Generated text' });
  await expect(diagram).toBeVisible();
  await expect(shortcuts.getByRole('link', { name: 'Library' })).toBeVisible();
  const workspaceGold = await page
    .locator('body')
    .evaluate((body) => getComputedStyle(body).backgroundColor);
  await expect(page.getByRole('main')).toHaveCSS('background-color', workspaceGold);

  for (const width of [1440, 1024, 640]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    await expectNoPageOverflow(page);
    const [n, t, s, d, g] = await Promise.all([
      editorBox(nav),
      editorBox(tools),
      editorBox(shortcuts),
      editorBox(diagram),
      editorBox(generated),
    ]);
    const midY = ({ y, height }: { y: number; height: number }) => y + height / 2;
    expect(midY(t)).toBeCloseTo(midY(n));
    expect(midY(s)).toBeCloseTo(midY(n));
    expect(t.x).toBeGreaterThan(n.x + n.width);
    expect(s.x).toBeGreaterThan(t.x + t.width);
    expect(d.y).toBeGreaterThan(t.y + t.height);
    expect(g.y).toBeGreaterThanOrEqual(d.y + d.height);
    await expectOutlinedControl(editorButton(tools, 'Split'));
    await expectOutlinedControl(editorButton(tools, 'Group'));
  }

  const count = nav.getByText('1/1', { exact: true });
  expect(await count.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);

  await expect(generated.getByRole('tab', { name: /I'rab/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const tabs = generated.getByRole('tablist');
  const tarkib = tabs.getByRole('tab', { name: /Tarkib/ });
  await tarkib.click();
  await expect(tarkib).toHaveAttribute('aria-selected', 'true');
  await expect(generated.getByRole('list', { name: 'Tarkib, bottom-up' })).toBeVisible();

  // Both header panels fit a narrow desktop and give focus back to their trigger.
  const settings = editorButton(shortcuts, 'Settings');
  await settings.click();
  await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).toBeInViewport({
    ratio: 1,
  });
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();
  const more = editorMore(page);
  await more.click();
  const actions = editorActions(page);
  await expect(actions).toBeInViewport({ ratio: 1 });
  await expect(editorButton(actions, 'Relate')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
});

test('More replaces the label picker and shows a cancellable tool in progress', async ({
  page,
}) => {
  await page.goto('/preview/blank');
  const diagram = page.getByTestId('diagram-host');
  const word = 'ذَهَبْتُ';
  await editorButton(diagram, word).click();
  const question = wordQuestion(page, 'type', word);
  await expect(question).toBeVisible();
  const more = editorMore(page);
  const actions = editorActions(page);
  await more.click();
  await expect(question).toHaveCount(0);
  await expect(actions).toBeVisible();
  await editorButton(actions, 'Relate').click();
  await expect(actions).toHaveCount(0);
  await expect(more).toHaveAttribute('data-active-tool', 'true');
  await expect(page.getByRole('status').filter({ hasText: /^RELATE/ })).toContainText(word);
  await more.click();
  await expect(editorButton(actions, 'Relate')).toHaveAttribute('aria-pressed', 'true');
  await editorButton(actions, 'Cancel tool').click();
  await expect(more).not.toHaveAttribute('data-active-tool');
  await expect(page.getByRole('status').filter({ hasText: /^RELATE/ })).toHaveCount(0);
  await expect(more).toBeFocused();
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`a low alternatives marker reveals its desktop choices (${reducedMotion})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.emulateMedia({ reducedMotion });
    await page.goto('/preview/examples/ex02');
    const marker = editorButton(page.getByTestId('diagram-host'), 'Alternative analyses');
    await marker.click();
    const inspector = page.getByRole('region', { name: /^Inspector for/ });
    const title = inspector.getByRole('heading', { name: 'Alternatives (وجوه)', exact: true });
    await expect(title).toBeFocused();
    await expect(title).toBeInViewport({ ratio: 1 });
    await expect(editorButton(inspector, 'فاعل مقدم')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(inspector).toHaveCount(0);
    await expect(marker).toBeFocused();
  });
}

test('the label header keeps the Arabic word prominent, with outlined keyboard controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/preview/blank');
  const word = 'ذَهَبْتُ';
  const tile = editorButton(page.getByTestId('diagram-host'), word);
  await tile.click();
  const roots = wordQuestion(page, 'type', word);
  await expectWordHeader(roots, word, 'نوع الكلمة');
  await expectOutlinedControl(editorButton(roots, 'Split'));
  await expectOutlinedControl(editorButton(roots, 'Leave out'));
  await editorButton(roots, 'فعل').click();

  const mixed = wordQuestion(page, 'label', word);
  await expectWordHeader(mixed, word, 'فعل');
  await expectOutlinedControl(editorButton(mixed, 'Back to the type'));
  await expectOutlinedControl(editorButton(mixed, 'Browse all'));
  await expectOutlinedControl(editorButton(mixed, 'Skip'));

  await mixed.getByRole('option', { name: 'فعل ماض, word type', exact: true }).click();
  const roles = wordQuestion(page, 'role', word);
  await expectWordHeader(roles, word, 'فعل ماض');
  await expectOutlinedControl(editorButton(roles, 'Undo last label'));
  const field = roles.getByRole('combobox');
  await expect(field).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  const close = editorButton(roles, 'Close');
  await expect(close).toBeFocused();
  await expect(close).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Tab');
  await expect(field).toBeFocused();

  await editorButton(roles, 'Back to labels').click();
  await mixedRole(mixed, 'فعل').click();
  const sarf = wordQuestion(page, 'class', word);
  await expectWordHeader(sarf, word, 'فعل');
  await expect(sarf.getByRole('group', { name: 'الصرف', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sarf).toHaveCount(0);
  await expect(
    page.getByTestId('diagram-host').getByRole('button', { name: /^ذَهَبْتُ,/ }),
  ).toBeFocused();
});
