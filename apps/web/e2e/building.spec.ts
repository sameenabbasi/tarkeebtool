import { expect, type Page, test } from '@playwright/test';

// Building a tarkīb in the editor (spec §13.2) on the bare practice sentence; nothing is saved.
const host = (p: Page) => p.getByTestId('diagram-host');
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t.replace(/[()]/g, '\\$&')}$`) });
const groupLabel = (p: Page, label: RegExp) => host(p).getByRole('button', { name: label });
const TYPE = { اسم: 'اسم noun', فعل: 'فعل verb', حرف: 'حرف particle' } as const;

const live = (p: Page) => p.locator('[role="dialog"]:not([inert])');

async function label(p: Page, word: string, type: keyof typeof TYPE, role: string) {
  await tile(p, word).click();
  const d = live(p);
  // isVisible() does not wait: let the popover open first, then see which step it is on.
  await expect(d).toBeVisible();
  if (await d.getByRole('button', { name: TYPE[type], exact: true }).isVisible()) {
    await d.getByRole('button', { name: TYPE[type], exact: true }).click();
  }
  await live(p).getByRole('option', { name: role, exact: true }).click();
  await expect(live(p))
    .toHaveCount(0, { timeout: 2000 })
    .catch(() => {});
  await p.keyboard.press('Escape');
}

/** v selects from the first word, l / h extend to the second (whichever side it is), g groups. */
async function group(p: Page, words: [string, string], construction: string, role: string | null) {
  await tile(p, words[0]).click(); // a labelled part: the cursor moves there, nothing opens
  await p.keyboard.press('v');
  await p.keyboard.down('Shift');
  await tile(p, words[1]).click(); // Shift-click adds a node to the selection
  await p.keyboard.up('Shift');
  await p.keyboard.press('g');
  const d = p.getByRole('dialog', { name: /^Choose the construction of the group/ });
  await d.getByRole('option', { name: construction, exact: true }).click();
  const r = p.getByRole('dialog', { name: /^Choose the role of the group/ });
  if (role) await r.getByRole('option', { name: role, exact: true }).click();
  else await p.keyboard.press('Escape');
  // The next group that needs work may open by itself; close it.
  await p.waitForTimeout(300);
  if (await live(p).count()) await p.keyboard.press('Escape');
}

test('split, label, group, relate and imply, then read the tarkīb', async ({ page: p }) => {
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('/preview/blank');
  await expect(p.getByText('Not started')).toBeVisible();

  // Split ذَهَبْتُ: S on its type step (the last letter is preselected; Enter cuts it off).
  await tile(p, 'ذَهَبْتُ').click();
  await p.keyboard.press('s');
  await p.keyboard.press('Enter');
  await p.keyboard.press('Escape');
  await expect(tile(p, 'ذَهَبْ')).toBeVisible();
  await p.keyboard.press('Escape');

  await label(p, 'ذَهَبْ', 'فعل', 'فعل');
  await label(p, 'تُ', 'اسم', 'فاعل');
  await label(p, 'مِنَ', 'حرف', 'حرف جر');
  await label(p, 'البَيْتِ', 'اسم', 'مجرور');
  await label(p, 'إِلَى', 'حرف', 'حرف جر');
  await label(p, 'المَسْجِدِ', 'اسم', 'مجرور');
  await expect(p.getByText('6 of 6 parts labelled')).toBeVisible();

  // Two جار ومجرور groups, each the متعلق of the clause; then the clause itself.
  await group(p, ['مِنَ', 'البَيْتِ'], 'جار ومجرور', 'متعلِّق');
  await group(p, ['المَسْجِدِ', 'إِلَى'], 'جار ومجرور', 'متعلِّق');
  await expect(groupLabel(p, /^Group جار ومجرور, متعلِّق/)).toHaveCount(2);
  await groupLabel(p, /^Group التركيب؟/).click();
  await live(p).getByRole('option', { name: 'جملة فعلية', exact: true }).click();
  await live(p).getByRole('option', { name: 'جملة ابتدائية', exact: true }).click();
  await expect(groupLabel(p, /^Group جملة فعلية خبرية, جملة ابتدائية/)).toBeVisible();
  await expect(p.getByText('Complete', { exact: true })).toBeVisible();

  await p.getByRole('tab', { name: /Tarkib/ }).click();
  const tarkib = p.getByRole('list', { name: 'Tarkib, bottom-up' }).locator('li');
  await expect(tarkib.last()).toHaveText(
    'The فعل (Verb) along with its فاعل (Doer) and متعلِّق (Connecting Phrase) and متعلِّق (Connecting Phrase) join up to become a جملة فعلية خبرية ابتدائية (Verbal Clause).',
  );
  await p.getByRole('tab', { name: /I'rab/ }).click();

  // Implied word (o on the cursor): an elided word after المَسْجِدِ; its text typed in the
  // menu's field, Enter adds it as محذوف. x erases it and u brings it back.
  await tile(p, 'المَسْجِدِ').focus();
  await p.keyboard.press('o');
  const imp = p.getByRole('dialog', { name: /^Add an implicit word/ });
  await expect(imp.getByRole('combobox')).toBeFocused();
  await p.keyboard.type('كائن');
  await expect(imp.getByRole('option').first()).toHaveAccessibleName('(كائن) محذوف');
  await p.keyboard.press('Enter');
  await expect(tile(p, '(كائن)')).toBeVisible();
  await tile(p, '(كائن)').focus();
  await p.keyboard.press('x');
  await expect(tile(p, '(كائن)')).toHaveCount(0);
  await p.keyboard.press('u');
  await expect(tile(p, '(كائن)')).toBeVisible();

  // Relate (a): mark تُ, move to ذَهَبْ (l: the neighbour on the right), a again: the relation
  // menu, search first.
  await tile(p, 'تُ').focus();
  await p.keyboard.press('a');
  await expect(p.getByRole('status').filter({ hasText: 'RELATE' })).toContainText('تُ');
  await p.keyboard.press('l');
  await expect(tile(p, 'ذَهَبْ')).toBeFocused();
  await p.keyboard.press('a');
  const rel = p.getByRole('dialog', { name: /^Relation from/ });
  await expect(rel.getByRole('combobox')).toBeFocused();
  await rel.getByRole('option', { name: 'مرجع الضمير' }).click();
  await expect(host(p).locator('[data-relation]')).toHaveCount(1);

  // The toolbar's Erase is a one-shot verb on the cursor: click a group's label (its menu
  // opens), then Erase: it is ungrouped, and the tool springs back to Select. Undo restores it.
  await groupLabel(p, /^Group جار ومجرور, متعلِّق/)
    .first()
    .click();
  await p.getByRole('button', { name: 'Erase', exact: true }).click();
  await expect(groupLabel(p, /^Group جار ومجرور/)).toHaveCount(1);
  await expect(p.getByRole('button', { name: 'Select', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await p.keyboard.press('Control+z');
  await expect(groupLabel(p, /^Group جار ومجرور/)).toHaveCount(2);

  await p.screenshot({ path: 'test-results/building.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('the inspector: class, attributes, position override and an advisory override', async ({
  page: p,
}) => {
  await p.goto('/preview/examples/ex01');
  await tile(p, 'الطَّالِبُ').click();
  await p.getByRole('button', { name: 'Inspector' }).click();
  const ins = p.getByRole('region', { name: 'Inspector for الطَّالِبُ' });
  await ins.getByRole('combobox', { name: 'Class' }).selectOption({ label: '  علم' });
  await expect(tile(p, 'الطَّالِبُ')).toHaveAttribute('aria-label', 'الطَّالِبُ, علم, فاعل');
  await ins.getByRole('combobox', { name: /^Position/ }).selectOption({ label: 'نصب' });
  // Fit is advice: a role the registry doesn't list here is kept, and noted.
  await ins.getByRole('button', { name: 'فاعل' }).first().click();
  const role = p.getByRole('dialog', { name: /role of الطَّالِبُ/ });
  await role.getByRole('combobox').fill('mudaf_ilayh');
  await role.getByRole('option', { name: /^مضاف إليه/ }).click();
  await expect(ins.getByText(/does not list مضاف إليه/)).toBeVisible();
  await ins.getByRole('button', { name: 'I mean this' }).first().click();
  await expect(ins.getByText(/Overridden/).first()).toBeVisible();
  await p.screenshot({ path: 'test-results/inspector.png', fullPage: true });
});

test('the inspector sections: a fact through a section, a cell through the ṣīgha grid', async ({
  page: p,
}) => {
  await p.goto('/preview/examples/ex03');
  await tile(p, 'أُقْسِمُ').click();
  await p.getByRole('button', { name: 'Inspector' }).click();
  const ins = p.getByRole('region', { name: 'Inspector for أُقْسِمُ' });
  const sarf = ins.getByRole('region', { name: /^الصرف/ });
  const grid = sarf.getByRole('grid', { name: /^الصيغة/ });
  const cell = (n: number) => grid.getByRole('gridcell', { name: new RegExp(`^#${n},`) });
  // Never pre-selected: nothing is recorded yet.
  await expect(grid.getByRole('gridcell', { selected: true })).toHaveCount(0);
  await cell(13).click();
  await expect(cell(13)).toHaveAttribute('aria-selected', 'true');
  // Keys move without choosing; Enter chooses. ← goes on in reading order (right to left).
  await p.keyboard.press('ArrowUp');
  await expect(cell(10)).toBeFocused();
  await p.keyboard.press('ArrowLeft');
  await expect(cell(11)).toBeFocused();
  await expect(cell(13)).toHaveAttribute('aria-selected', 'true');
  await p.keyboard.press('Enter');
  await expect(cell(11)).toHaveAttribute('aria-selected', 'true');
  // Person, gender and number went in as one step: one undo brings #13 back.
  await p.keyboard.press('Control+z');
  await expect(cell(13)).toHaveAttribute('aria-selected', 'true');

  // A fact through a section: the kind of last letter, from the course's pairs.
  const ending = sarf.getByRole('combobox', { name: /^نوع الآخر/ });
  await ending.selectOption({ label: 'صحيح الآخر · sound ending' });
  await expect(ending).toHaveValue('sahih');
  // The dictionary is shut until opened; the root is its letter boxes.
  await ins.getByRole('button', { name: /^المعجم/ }).click();
  const mujam = ins.getByRole('region', { name: /^المعجم/ });
  await mujam.getByRole('textbox', { name: 'Root letter 1' }).fill('ق');
  await expect(mujam.getByRole('textbox', { name: 'Root letter 2' })).toBeFocused();
  await p.keyboard.type('س');
  await p.keyboard.type('م');
  await p.keyboard.press('Enter');
  // Recorded as one step (undo outside the boxes: inside one it is the field's own).
  await ins.getByRole('button', { name: /^المعجم/ }).focus();
  await p.keyboard.press('Control+z');
  await expect(mujam.getByRole('textbox', { name: 'Root letter 1' })).toHaveValue('');
  await p.keyboard.press('Control+Shift+z');
  await expect(mujam.getByRole('textbox', { name: 'Root letter 3' })).toHaveValue('م');
  await p.screenshot({ path: 'test-results/inspector-sections.png', fullPage: true });
  await grid.screenshot({ path: 'test-results/sigha-grid.png' });
});

test('top-down: a construction first, its slots, then the words that fill them', async ({
  page: p,
}) => {
  await p.goto('/preview/blank');
  await expect(tile(p, 'مِنَ')).toBeVisible();
  // The toolbar's Group with nothing picked waits for clicks, then "Group them" (or Enter).
  await p.getByRole('button', { name: 'Group', exact: true }).click();
  await tile(p, 'مِنَ').click();
  await tile(p, 'البَيْتِ').click();
  await p.keyboard.press('Enter');
  await p
    .getByRole('dialog', { name: /^Choose the construction of the group/ })
    .getByRole('option', { name: 'جار ومجرور', exact: true })
    .click();
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Inspector' }).click();
  const ins = p.getByRole('region', { name: /^Inspector for/ });
  await ins.getByRole('button', { name: /Add the missing required slots/ }).click();
  // Close it again: it follows the cursor, and its height would shift the page under the clicks.
  await p.getByRole('button', { name: 'Inspector', exact: true }).first().click();
  await expect(ins).toHaveCount(0);
  const hole = (r: string) => host(p).getByRole('button', { name: `Empty slot: ${r}` });
  await expect(hole('حرف جر')).toBeVisible();
  await hole('حرف جر').click();
  await tile(p, 'مِنَ').click();
  await hole('مجرور').click();
  await tile(p, 'البَيْتِ').click();
  await expect(host(p).locator('[data-hole]')).toHaveCount(0);
  await expect(host(p).getByRole('button', { name: 'Role for مِنَ: حرف جر' })).toBeVisible();
  await expect(host(p).getByRole('button', { name: 'Role for البَيْتِ: مجرور' })).toBeVisible();
  await p.screenshot({ path: 'test-results/top-down.png', fullPage: true });
});

test('a preset builds a standard analysis with its implied words', async ({ page: p }) => {
  await p.goto('/preview/blank');
  await expect(tile(p, 'المَسْجِدِ')).toBeVisible();
  // Space puts the cursor's node in the selection; the hint line offers Preset….
  await tile(p, 'المَسْجِدِ').focus();
  await p.keyboard.press('Space');
  await p.getByRole('button', { name: 'Preset…' }).click();
  const d = p.getByRole('dialog', { name: 'Apply a preset to the picked parts' });
  await expect(d.getByRole('combobox')).toBeFocused();
  // Presets needing two parts can't be picked with one.
  await expect(d.getByRole('option', { name: 'خبر شبه جملة متعلق بمحذوف (اسم)' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await d.getByRole('option', { name: 'التحذير' }).click();
  await expect(tile(p, '(احذر)')).toBeVisible();
  await expect(host(p).getByRole('button', { name: 'Role for المَسْجِدِ: مفعول به' })).toBeVisible();
  await expect(host(p).getByRole('button', { name: /^Group جملة فعلية/ })).toBeVisible();
});
