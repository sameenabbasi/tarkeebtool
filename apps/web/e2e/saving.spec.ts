import { expect, type Page, test } from '@playwright/test';

// The real editor route, saving to the e2e test database (see playwright.config.ts).
const host = (p: Page) => p.getByTestId('diagram-host');
/** Form fields are labelled "English name + Arabic name"; match the English start. */
const field = (p: Page, name: string) =>
  p.getByRole('textbox', { name: new RegExp(`^${name.replace(/[/]/g, '\\/')}( |$)`) });
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
const TYPE = { اسم: 'اسم noun', فعل: 'فعل verb', حرف: 'حرف particle' } as const;

async function label(p: Page, word: string, type: keyof typeof TYPE, role: string) {
  await p
    .getByRole('dialog', { name: `Choose the type of ${word}`, exact: true })
    .getByRole('button', { name: TYPE[type], exact: true })
    .click();
  await p
    .getByRole('dialog', { name: `Choose the role of ${word}`, exact: true })
    .getByRole('option', { name: role, exact: true })
    .click();
}

async function saveNote(p: Page, word: string, fields: Record<string, string>) {
  await tile(p, word).click();
  await p.getByRole('button', { name: 'Notes' }).click();
  for (const [name, value] of Object.entries(fields)) {
    await field(p, name).fill(value);
  }
  await p.getByRole('button', { name: 'Save to vocab bank' }).click();
  await expect(p.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await p.getByRole('button', { name: 'Notes' }).click();
}

test('edits are saved, notes reach all three banks, and Remove can be undone', async ({
  page: p,
}) => {
  await p.goto('/books/practice-sentences/1');
  await expect(p.getByText('Not started')).toBeVisible();

  // Ask both records a type and a role for each word we want to save to a bank.
  await tile(p, 'ذَهَبْتُ').click();
  await p.getByRole('switch', { name: 'Ask both' }).click();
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

  // Notes start with only the word, as written; one entry per bank.
  await tile(p, 'المَسْجِدِ').click();
  await p.getByRole('button', { name: 'Notes' }).click();
  await expect(field(p, 'Singular')).toHaveValue('المَسْجِدِ');
  await p.getByRole('button', { name: 'Notes' }).click();
  await saveNote(p, 'المَسْجِدِ', { Singular: 'مَسْجِد', English: 'mosque' });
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
  await p.getByRole('option', { name: 'فعل, word type', exact: true }).click();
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

test('the seeded spec examples open complete, with their readings', async ({ page: p }) => {
  await p.goto('/books/spec-examples/2');
  await expect(p.getByText('Complete', { exact: true })).toBeVisible();
  await expect(p.getByRole('combobox', { name: 'Reading' })).toHaveValue(/rd18/);
  await expect(host(p).getByRole('button', { name: /^Group جملة اسمية خبرية/ })).toBeVisible();
});
