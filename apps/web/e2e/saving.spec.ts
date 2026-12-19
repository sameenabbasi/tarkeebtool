import { expect, type Locator, type Page, test } from '@playwright/test';
import { chooseEditorAction } from './editor-more.ts';
import { labelRole as label, wordQuestion } from './word-labels.ts';

// The real editor route, saving to the e2e test database (see playwright.config.ts).
const host = (p: Page) => p.getByTestId('diagram-host');
/** Form fields are labelled "English name + Arabic name"; match the English start. */
const field = (p: Locator, name: string) =>
  p.getByRole('textbox', { name: new RegExp(`^${name.replace(/[/]/g, '\\/')}( |$)`) });
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
async function saveNote(p: Page, word: string, fields: Record<string, string>, prefilled?: string) {
  const card = p.getByRole('region', { name: `Notes for ${word}` });
  await tile(p, word).click();
  await chooseEditorAction(p, 'Notes');
  await expect(card).toBeVisible();
  if (prefilled) await expect(field(card, prefilled)).toHaveValue(word);
  for (const [name, value] of Object.entries(fields)) {
    await field(card, name).fill(value);
  }
  await card.getByRole('button', { name: 'Save to vocab bank' }).click();
  await expect(card.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await chooseEditorAction(p, 'Notes');
  await expect(card).toHaveCount(0);
}

test('edits are saved, notes reach all three banks, and Remove can be undone', async ({
  page: p,
}) => {
  await p.goto('/books/practice-sentences/1');
  await expect(p.getByText('Not started')).toBeVisible();

  // Give each word we want to save to a bank a type and a role.
  await tile(p, 'ذَهَبْتُ').click();
  await label(p, 'ذَهَبْتُ', 'فعل', 'فعل');
  await tile(p, 'إِلَى').click();
  await label(p, 'إِلَى', 'حرف', 'حرف جر');
  await label(p, 'المَسْجِدِ', 'اسم', 'مجرور');
  await p.keyboard.press('Escape');
  await expect(p.getByText('Saved', { exact: true })).toBeVisible();

  // Reload: the labels came back from the database.
  await p.reload();
  await expect(p.getByText('3 of 5 parts labelled')).toBeVisible();
  await expect(host(p).getByRole('button', { name: 'Role for المَسْجِدِ: مجرور' })).toBeVisible();

  // The edit history was saved too (spec §13.1). Undo the role: the type still counts as a
  // label. Undo the type as well and the part no longer counts. Redo restores each in turn.
  await expect(p.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await p.keyboard.press('Control+z');
  await expect(tile(p, 'المَسْجِدِ')).toHaveAccessibleName('المَسْجِدِ, اسم');
  await expect(p.getByText('3 of 5 parts labelled')).toBeVisible();
  await p.keyboard.press('Control+z');
  await expect(p.getByText('2 of 5 parts labelled')).toBeVisible();
  await p.keyboard.press('Control+Shift+z');
  await expect(p.getByText('3 of 5 parts labelled')).toBeVisible();
  await expect(tile(p, 'المَسْجِدِ')).toHaveAccessibleName('المَسْجِدِ, اسم');
  await p.keyboard.press('Control+Shift+z');
  await expect(tile(p, 'المَسْجِدِ')).toHaveAccessibleName('المَسْجِدِ, اسم, مجرور');
  await expect(p.getByText('Saved', { exact: true })).toBeVisible();
  await p.reload();
  await expect(p.getByText('3 of 5 parts labelled')).toBeVisible();
  await expect(p.getByRole('button', { name: 'Redo' })).toBeDisabled();

  // Notes start with the word as written; save one entry per bank.
  await saveNote(p, 'المَسْجِدِ', { Singular: 'مَسْجِد', English: 'mosque' }, 'Singular');
  await saveNote(p, 'ذَهَبْتُ', { Past: 'ذَهَبَ', 'Present / future': 'يَذْهَبُ', English: 'to go' });
  await saveNote(p, 'إِلَى', { Meaning: 'to, towards' });

  // The banks list them, each seen in this sentence.
  for (const [bank, word] of [
    ['isms', 'مَسْجِد'],
    ['verbs', 'ذَهَبَ'],
    ['particles', 'إِلَى'],
  ] as const) {
    await p.goto(`/vocab/${bank}`);
    await expect(p.getByRole('main').getByText(word).first()).toBeVisible();
  }
  await p.goto('/vocab/isms');
  const entry = p.getByRole('region', { name: 'Entry: مَسْجِد' });
  await expect(entry.getByText('Seen in')).toBeVisible();

  // Remove → Undo keeps it; Remove again and let the message run out → gone for good.
  await entry.getByRole('button', { name: 'Remove from bank' }).click();
  await expect(entry).toHaveCount(0);
  await p.getByRole('button', { name: 'Undo' }).click();
  await expect(p.getByRole('main').getByText('مَسْجِد').first()).toBeVisible();

  await p.getByRole('main').getByText('مَسْجِد').first().click();
  await p.getByRole('button', { name: 'Remove from bank' }).click();
  await expect(p.getByRole('button', { name: 'Undo' })).toHaveCount(0, { timeout: 10_000 });
  await p.reload();
  await expect(p.getByText('Words arrive here from Notes in the editor.')).toBeVisible();
});

test('a delayed edit survives reopening the sentence and cannot follow an account change', async ({
  page: p,
}) => {
  const signup = async (name: string) => {
    const response = await p.request.post('/api/auth/signup', {
      data: { username: `${name}_${Date.now()}`, password: 'autosave test password' },
    });
    expect(response.status()).toBe(201);
  };
  await signup('first');
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let committed = false;
  let path = '';
  await p.route('**/api/analyses/*', async (route) => {
    if (route.request().method() !== 'PUT' || committed) return route.continue();
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    path = new URL(response.url()).pathname;
    committed = true;
    await held;
    await route.fulfill({ response });
  });

  await p.goto('/books/practice-sentences/1');
  const word = tile(p, 'ذَهَبْتُ');
  await word.click();
  await wordQuestion(p, 'type', 'ذَهَبْتُ').getByRole('button', { name: 'فعل', exact: true }).click();
  await p.keyboard.press('Escape');
  await expect.poll(() => committed).toBe(true);
  await p.keyboard.press('Control+z');
  await expect(p.getByRole('button', { name: 'Redo' })).toBeEnabled();
  await p.getByRole('link', { name: 'Library' }).click();
  await expect(p.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  const closing = p.waitForEvent('dialog');
  await p.close({ runBeforeUnload: true });
  const prompt = await closing;
  expect(prompt.type()).toBe('beforeunload');
  await prompt.dismiss();
  await p.goBack();
  await expect(p.getByText('Loading…', { exact: true })).toBeVisible();
  release();
  await expect(p.getByRole('button', { name: 'Redo' })).toBeEnabled();
  await expect(p.getByText('Not started')).toBeVisible();

  // Another tab replaces the shared session while the first learner's editor is still open.
  await signup('second');
  const stale = p.waitForResponse((r) => r.url().endsWith(path) && r.request().method() === 'PUT');
  await p.keyboard.press('Control+Shift+z');
  expect((await stale).status()).toBe(409);
  await expect(p.getByRole('alert')).toContainText('Account changed');
  expect(await (await p.request.get(path)).json()).toMatchObject({ doc: null, lastSeq: 0 });
});

test('a failed save is separate from Complete and can be retried without losing the edit', async ({
  page: p,
}) => {
  const signup = await p.request.post('/api/auth/signup', {
    data: { username: `retry_${Date.now().toString(36)}`, password: 'another test learner' },
  });
  expect(signup.status()).toBe(201);
  const { sentence } = await (await p.request.get('/api/books/spec-examples/sentences/1')).json();
  let firstSave = true;
  await p.route(`**/api/analyses/${sentence.id}`, async (route) => {
    if (route.request().method() !== 'PUT' || !firstSave) return route.continue();
    firstSave = false;
    await route.fulfill({ status: 503, json: { message: 'Temporarily unavailable' } });
  });
  await p.goto('/books/spec-examples/1');
  const card = p.getByRole('region', { name: 'Sentence analysis' });
  await expect(card.getByText('Complete', { exact: true })).toBeVisible();
  const word = 'كِتَابَ';
  await tile(p, word).click();
  await tile(p, word).click();
  await wordQuestion(p, 'label', word)
    .getByRole('option', { name: 'اسم جنس, word type', exact: true })
    .click();
  await p.keyboard.press('Escape');

  const alert = card.getByRole('alert');
  await expect(alert).toHaveText('Not saved: Temporarily unavailable');
  await expect(alert).toHaveCSS('background-color', 'rgb(255, 235, 219)');
  await expect(alert.locator('svg')).toBeVisible();
  await expect(card.getByText('Complete', { exact: true })).toBeVisible();
  const retry = card.getByRole('button', { name: 'Retry save' });
  await retry.press('Enter');
  await expect(alert).toHaveCount(0);
  await expect(card.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(card.getByText('Saved', { exact: true })).toBeVisible();
  await p.reload();
  await expect(tile(p, word)).toHaveAccessibleName(`${word}, اسم جنس, مضاف`);
});

test('the seeded spec examples open complete, with their readings', async ({ page: p }) => {
  await p.goto('/books/spec-examples/2');
  await expect(p.getByText('Complete', { exact: true })).toBeVisible();
  await expect(p.getByRole('combobox', { name: 'Reading' })).toHaveValue(/rd18/);
  await expect(host(p).getByRole('button', { name: /^Group جملة اسمية خبرية/ })).toBeVisible();
});
