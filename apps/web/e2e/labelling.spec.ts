import { expect, type Page, test } from '@playwright/test';

const host = (p: Page) => p.getByTestId('diagram-host');
const tile = (p: Page, text: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${text}$`) });
const live = (p: Page) => p.locator('[role="dialog"]:not([inert])');
const dialog = (p: Page, step: 'type' | 'label' | 'class' | 'role', word: string) =>
  live(p).and(p.getByRole('dialog', { name: `Choose the ${step} of ${word}`, exact: true }));
type Root = 'اسم' | 'فعل' | 'حرف';
const type = (p: Page, word: string, root: Root) =>
  dialog(p, 'type', word).getByRole('button', { name: root, exact: true });
const pickRole = (p: Page, word: string, role: string) =>
  dialog(p, 'label', word).getByRole('option', { name: new RegExp(`^${role}, role(?:,|$)`) });
const skip = (p: Page) => live(p).getByRole('button', { name: 'Skip', exact: true });

test.beforeEach(async ({ page: p }) => {
  await p.goto('/preview/split');
  await expect(p.getByText('Not started')).toBeVisible();
  await expect(p.getByText('5 words · 6 parts')).toBeVisible();
});

test('basic word types come first, without English glosses, search or Ask both', async ({
  page: p,
}) => {
  await tile(p, 'ذَهَبْ').click();
  const roots = dialog(p, 'type', 'ذَهَبْ').getByRole('group', { name: 'Word type', exact: true });
  await expect(roots.getByRole('button')).toHaveCount(3);
  for (const root of ['اسم', 'فعل', 'حرف'] as const)
    await expect(type(p, 'ذَهَبْ', root)).toBeVisible();
  await expect(roots).not.toContainText(/[A-Za-z]/);
  await expect(live(p).getByRole('combobox')).toHaveCount(0);
  await expect(p.getByText('Ask both', { exact: true })).toHaveCount(0);
  await type(p, 'ذَهَبْ', 'فعل').click();
  await expect(tile(p, 'ذَهَبْ')).toHaveAccessibleName('ذَهَبْ, فعل');
  const mixed = dialog(p, 'label', 'ذَهَبْ');
  await expect(mixed.getByRole('group', { name: 'الإعراب', exact: true })).toHaveCount(1);
  await expect(mixed.getByRole('group', { name: 'الصرف', exact: true })).toHaveCount(1);
  await expect(mixed.getByRole('listbox')).not.toContainText(/[A-Za-z]/);
  await skip(p).click();
  await expect(dialog(p, 'type', 'تُ')).toBeVisible();
  await expect(host(p).getByRole('button', { name: 'Role for ذَهَبْ: فعل' })).toHaveCount(0);
});

test('a precise type replaces the broad one and opens just the role picker', async ({
  page: p,
}) => {
  await tile(p, 'مِنَ').click();
  await type(p, 'مِنَ', 'حرف').click();
  const mixed = dialog(p, 'label', 'مِنَ');
  await mixed.getByRole('combobox').fill('preposition');
  const sameRole = mixed.getByRole('option', { name: /^حرف جر, role(?:,|$)/ });
  const sameType = mixed.getByRole('option', { name: 'حرف جر, word type', exact: true });
  await expect(sameRole.getByText('دور', { exact: true })).toBeVisible();
  await expect(sameType.getByText('نوع', { exact: true })).toBeVisible();
  await sameType.click();
  await expect(tile(p, 'مِنَ')).toHaveAccessibleName('مِنَ, حرف جر');
  const roles = dialog(p, 'role', 'مِنَ');
  await expect(roles.getByRole('combobox', { name: 'Search all roles' })).toBeFocused();
  await expect(roles.getByRole('group', { name: 'الصرف' })).toHaveCount(0);
  await skip(p).click();
  await expect(dialog(p, 'type', 'البَيْتِ')).toBeVisible();
  await expect(tile(p, 'مِنَ')).toHaveAccessibleName('مِنَ, حرف جر');
});

test('a role opens just ṣarf, scoped to the root; a compatible refinement retains the role', async ({
  page: p,
}) => {
  await tile(p, 'ذَهَبْ').click();
  await type(p, 'ذَهَبْ', 'فعل').click();
  await pickRole(p, 'ذَهَبْ', 'فعل').click();
  const classes = dialog(p, 'class', 'ذَهَبْ');
  await expect(classes.getByRole('combobox', { name: 'Search word types' })).toBeFocused();
  await expect(classes.getByRole('group', { name: 'الإعراب' })).toHaveCount(0);
  await classes.getByRole('combobox').fill('preposition');
  await expect(classes.getByRole('option')).toHaveCount(0);
  await classes.getByRole('combobox').fill('past tense');
  await classes.getByRole('option', { name: 'فعل ماض, word type', exact: true }).click();
  await expect(dialog(p, 'type', 'تُ')).toBeVisible();
  await expect(tile(p, 'ذَهَبْ')).toHaveAccessibleName('ذَهَبْ, فعل ماض, فعل');
});

test('the full role walk writes iʿrāb without any grouping prompt', async ({ page: p }) => {
  await tile(p, 'ذَهَبْ').click();
  const plan: [string, Root, string][] = [
    ['ذَهَبْ', 'فعل', 'فعل'],
    ['تُ', 'اسم', 'فاعل'],
    ['مِنَ', 'حرف', 'حرف جر'],
    ['البَيْتِ', 'اسم', 'مجرور'],
    ['إِلَى', 'حرف', 'حرف جر'],
    ['المَسْجِدِ', 'اسم', 'مجرور'],
  ];
  for (const [word, root, role] of plan) {
    await type(p, word, root).click();
    const menu = dialog(p, 'label', word);
    await menu.getByRole('combobox').fill(role);
    await pickRole(p, word, role).click();
    await expect(dialog(p, 'class', word)).toBeVisible();
    await skip(p).click();
    await expect(tile(p, word)).toHaveAccessibleName(`${word}, ${root}, ${role}`);
  }
  await expect(live(p)).toHaveCount(0);
  await expect(p.getByText('6 of 6 parts labelled')).toBeVisible();
  await expect(p.getByRole('region', { name: 'Structure still to do' })).toHaveCount(0);
  await expect(p.getByRole('button', { name: /Group parts|Name sentence group/ })).toHaveCount(0);
  await expect(p.getByRole('button', { name: 'Group', exact: true })).toBeVisible();
  await expect(tile(p, 'المَسْجِدِ')).toBeFocused();
  await p.getByRole('button', { name: 'Settings', exact: true }).click();
  await p.getByRole('switch', { name: 'Generated text' }).click();
  await p.keyboard.press('Escape');
  const lines = p.getByRole('list', { name: "I'rab, word by word" }).locator('li');
  await expect(lines).toHaveCount(6);
  await expect(lines.nth(1)).toHaveText('تُ: فاعل.');
  await expect(lines.nth(3)).toHaveText('البَيْتِ: مجرور بـ«مِنْ».');
});

test('Back and Backspace revisit the previous question and do not undo a choice', async ({
  page: p,
}) => {
  await tile(p, 'ذَهَبْ').click();
  await p.keyboard.press('2');
  await pickRole(p, 'ذَهَبْ', 'فعل').click();
  await expect(dialog(p, 'class', 'ذَهَبْ').getByRole('combobox')).toBeFocused();
  await p.keyboard.press('Backspace');
  await expect(dialog(p, 'label', 'ذَهَبْ').getByRole('combobox')).toBeFocused();
  await live(p).getByRole('button', { name: 'Back to the type' }).click();
  await expect(type(p, 'ذَهَبْ', 'فعل')).toHaveAttribute('aria-pressed', 'true');
  await expect(tile(p, 'ذَهَبْ')).toHaveAccessibleName('ذَهَبْ, فعل, فعل');
  await p.keyboard.press('Escape');
  await expect(live(p)).toHaveCount(0);
  await expect(tile(p, 'ذَهَبْ')).toBeFocused();
});

test('reopening a labelled word allows edits without starting a new walk', async ({ page: p }) => {
  await tile(p, 'ذَهَبْ').click();
  await type(p, 'ذَهَبْ', 'فعل').click();
  await pickRole(p, 'ذَهَبْ', 'فعل').click();
  await skip(p).click();
  await expect(dialog(p, 'type', 'تُ')).toBeVisible();
  await p.keyboard.press('Escape');
  await tile(p, 'ذَهَبْ').click();
  await expect(live(p)).toHaveCount(0);
  await tile(p, 'ذَهَبْ').click();
  await expect(
    dialog(p, 'label', 'ذَهَبْ').getByRole('option', { name: 'فعل, role, current', exact: true }),
  ).toBeVisible();
  await skip(p).click();
  await expect(live(p)).toHaveCount(0);
  await host(p).getByRole('button', { name: 'Role for ذَهَبْ: فعل' }).click();
  await expect(dialog(p, 'role', 'ذَهَبْ')).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(tile(p, 'ذَهَبْ')).toBeFocused();
  await p.keyboard.press('r');
  await expect(dialog(p, 'role', 'ذَهَبْ').getByRole('combobox')).toBeFocused();
});

test('Undo from the next question restores the preceding picker and keeps the basic type', async ({
  page: p,
}) => {
  await tile(p, 'ذَهَبْ').click();
  await type(p, 'ذَهَبْ', 'فعل').click();
  await pickRole(p, 'ذَهَبْ', 'فعل').click();
  await skip(p).click();
  await expect(dialog(p, 'type', 'تُ').getByRole('group', { name: 'Word type' })).toBeFocused();
  await p.keyboard.press('Control+z');
  await expect(dialog(p, 'label', 'ذَهَبْ').getByRole('combobox')).toBeFocused();
  await expect(tile(p, 'ذَهَبْ')).toHaveAccessibleName('ذَهَبْ, فعل');
  await p.keyboard.press('Escape');
  await p.keyboard.press('u');
  await expect(tile(p, 'ذَهَبْ')).toHaveAccessibleName('ذَهَبْ');
  await p.keyboard.press('Control+r');
  await expect(tile(p, 'ذَهَبْ')).toHaveAccessibleName('ذَهَبْ, فعل');
});

test('a click during the advance wins over the advance', async ({ page: p }) => {
  await p.clock.install();
  await tile(p, 'ذَهَبْ').click();
  await type(p, 'ذَهَبْ', 'فعل').click();
  await p.clock.pauseAt(Date.now() + 1000);
  await skip(p).click();
  await p.clock.runFor(120);
  await expect(tile(p, 'ذَهَبْ')).toHaveAccessibleName('ذَهَبْ, فعل');
  await expect(live(p)).toHaveCount(0);
  await tile(p, 'مِنَ').click();
  await expect(dialog(p, 'type', 'مِنَ')).toBeVisible();
  await p.clock.runFor(400);
  await expect(dialog(p, 'type', 'مِنَ')).toBeVisible();
  await expect(dialog(p, 'type', 'تُ')).toHaveCount(0);
});

test('a root change that clears the old role can be undone', async ({ page: p }) => {
  await tile(p, 'ذَهَبْ').click();
  await type(p, 'ذَهَبْ', 'فعل').click();
  await pickRole(p, 'ذَهَبْ', 'فعل').click();
  await live(p).getByRole('button', { name: 'Back to labels' }).click();
  await live(p).getByRole('button', { name: 'Back to the type' }).click();
  await type(p, 'ذَهَبْ', 'اسم').click();
  await expect(tile(p, 'ذَهَبْ')).toHaveAccessibleName('ذَهَبْ, اسم');
  await expect(
    live(p).getByText('Changing the word type cleared the previous role.', { exact: true }),
  ).toBeVisible();
  await live(p).getByRole('button', { name: 'Undo last label' }).click();
  await expect(tile(p, 'ذَهَبْ')).toHaveAccessibleName('ذَهَبْ, فعل, فعل');
});

for (const key of ['1', 'f', 'Shift+Digit4']) {
  test(`a quick ${key} reveals the next picker without committing a type or firing a shortcut`, async ({
    page: p,
  }) => {
    await tile(p, 'ذَهَبْ').click();
    await p.keyboard.press('2');
    await p.keyboard.press('Space');
    await p.keyboard.press(key);
    await expect(dialog(p, 'type', 'تُ')).toBeVisible();
    await expect(tile(p, 'تُ')).toHaveAccessibleName('تُ');
    await expect(host(p).locator('[data-hint]')).toHaveCount(0);
    await p.keyboard.press('1');
    await expect(tile(p, 'تُ')).toHaveAccessibleName('تُ, اسم');
  });
}

test('browse and multilingual search find choices beyond the shortlist', async ({ page: p }) => {
  await tile(p, 'مِنَ').click();
  await type(p, 'مِنَ', 'حرف').click();
  const menu = dialog(p, 'label', 'مِنَ');
  await expect(menu.locator('[data-kind="role"]')).toHaveCount(4);
  await menu.getByRole('button', { name: 'Browse all', exact: true }).click();
  expect(await menu.getByRole('option').count()).toBeGreaterThan(7);
  const field = menu.getByRole('combobox');
  await field.fill('emphasis');
  await expect(menu.getByRole('option', { name: /^حرف توكيد.*word type$/ })).toBeVisible();
  await field.fill('Hrf jr');
  await expect(menu.getByRole('option').first()).toHaveAccessibleName(/^حرف جر, role/);
  await field.fill('حرف جر');
  await expect(menu.getByRole('option', { name: 'حرف جر, word type', exact: true })).toBeVisible();
});

test('empty search supports keyboard skip while digit and arrow selection still work', async ({
  page: p,
}) => {
  await expect(tile(p, 'ذَهَبْ')).toBeVisible();
  await p.keyboard.press('n');
  await expect(tile(p, 'ذَهَبْ')).toBeFocused();
  await p.keyboard.press('Enter');
  await p.keyboard.press('2');
  const search = dialog(p, 'label', 'ذَهَبْ').getByRole('combobox');
  await expect(search).toBeFocused();
  const first = await search.getAttribute('aria-activedescendant');
  await p.keyboard.press('ArrowDown');
  expect(await search.getAttribute('aria-activedescendant')).not.toBe(first);
  await p.keyboard.press('ArrowUp');
  await expect(search).toHaveAttribute('aria-activedescendant', first ?? '');
  await p.keyboard.press('1');
  await expect(dialog(p, 'class', 'ذَهَبْ').getByRole('combobox')).toBeFocused();
  await p.keyboard.press('Space');
  await expect(dialog(p, 'type', 'تُ')).toBeVisible();
});

test('reduced motion does not slide between steps or delay the next question', async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await tile(p, 'ذَهَبْ').click();
  await type(p, 'ذَهَبْ', 'فعل').click();
  await expect(live(p).locator('[data-step-dir]')).toHaveCount(0);
  await p.keyboard.press('Space');
  await expect(dialog(p, 'type', 'تُ')).toBeVisible({ timeout: 150 });
  await p.keyboard.press('Escape');
  await expect(live(p)).toHaveCount(0);
});

test('Escape immediately after Skip stops the advance', async ({ page: p }) => {
  await tile(p, 'ذَهَبْ').click();
  await p.keyboard.press('2');
  await p.keyboard.press('Space');
  await p.keyboard.press('Escape');
  await expect(live(p)).toHaveCount(0);
  await expect(tile(p, 'ذَهَبْ')).toBeFocused();
});
