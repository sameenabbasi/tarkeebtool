import { expect, type Locator, type Page, test } from '@playwright/test';
import { editorActions, editorMore } from './editor-more.ts';

/**
 * The keyboard rules on every screen (labelling flow v2, carried past the editor): search first,
 * one Tab stop per list with arrow keys and h j k l, Esc closes and focus goes back to the opener,
 * no single key fires in a field or behind a modal. Keys only: no click, hover or focus() call.
 */
const focused = (l: Locator) => l.evaluate((el) => el === document.activeElement);

/** Tab (or Shift+Tab) until `target` has focus; fails if it never does. */
async function tabTo(p: Page, target: Locator, back = false, max = 80) {
  for (let i = 0; i < max; i++) {
    if ((await target.count()) && (await focused(target.first()))) return;
    await p.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  }
  await expect(target).toBeFocused();
}

/** A visible focus ring: the global :focus-visible outline. */
const ringOn = (l: Locator) =>
  l.evaluate((el) => {
    const s = getComputedStyle(el);
    return s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0;
  });

test.describe('with a learner of its own', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('keys only: Library → a book → Contents → a sentence → Settings → My terms → vocab', async ({
    page: p,
  }) => {
    const username = `keys_${Date.now().toString(36)}`;
    expect(
      (
        await p.request.post('/api/auth/signup', { data: { username, password: 'keyboard only' } })
      ).status(),
    ).toBe(201);
    // Something to find in the vocab bank and in My terms.
    const vocab = await p.request.post('/api/vocab/isms', {
      data: {
        entry: {
          singular: 'كِتَاب',
          soundPlurals: [],
          brokenPlurals: ['كُتُب'],
          english: 'book',
          root: [],
        },
      },
    });
    expect(vocab.ok()).toBe(true);
    const term = await p.request.put('/api/terms', {
      data: { id: 'user/cx/keys_test', kind: 'cx', ar: 'تركيب المفاتيح', en: 'keys test' },
    });
    expect(term.ok()).toBe(true);

    // ---- Library: every book is reachable with Tab, with a focus ring; Enter opens it.
    await p.goto('/');
    await expect(p.getByRole('heading', { name: 'Welcome', exact: true })).toBeVisible();
    const qisas = p.getByRole('link', { name: /قصص النبيين/ }).last();
    await tabTo(p, qisas);
    expect(await ringOn(qisas)).toBe(true);
    await p.keyboard.press('Enter');
    await expect(p).toHaveURL(/\/books\/qisas\/1$/);
    const host = p.getByTestId('diagram-host');
    await expect(host.locator('[data-nav]').first()).toBeVisible();

    // ---- A sentence: a motion puts the cursor (focus) on the diagram.
    await p.keyboard.press('w');
    await expect(host.locator('[data-nav]:focus')).toHaveCount(1);

    // ---- Contents: Shift+Tab back to the title; Enter opens it on the current square.
    const title = p.getByRole('button', { name: /^Contents:/ });
    await tabTo(p, title, true);
    await p.keyboard.press('Enter');
    const panel = p.getByRole('dialog', { name: 'Contents' });
    const here = panel.getByRole('button', { name: 'Sentence 1, not started, where you are' });
    const label = () => p.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    await expect(here).toBeFocused();
    // One Tab stop for all the squares (roving tabindex).
    await expect(panel.locator('[data-square][tabindex="0"]')).toHaveCount(1);
    await p.keyboard.press('l');
    expect(await label()).toBe('Sentence 2, not started');
    await expect(panel.locator('[data-square][tabindex="0"]')).toHaveAttribute(
      'aria-label',
      'Sentence 2, not started',
    );
    await p.keyboard.press('ArrowLeft');
    await expect(here).toBeFocused();
    await p.keyboard.press('End');
    expect(await label()).toBe('Sentence 2, not started');
    await p.keyboard.press('Home');
    await expect(here).toBeFocused();
    // j: down past the squares to the next section's row; Enter opens it; j again: its squares.
    await p.keyboard.press('j');
    const row = panel.locator('[data-row]:focus');
    await expect(row).toHaveAttribute('aria-expanded', 'false');
    await p.keyboard.press('Enter');
    await expect(row).toHaveAttribute('aria-expanded', 'true');
    await p.keyboard.press('j');
    expect(await label()).toBe('Sentence 1, not started');
    await p.keyboard.press('k');
    await expect(panel.locator('[data-row]:focus')).toHaveCount(1);
    // A key that means something in the editor does nothing in here.
    await p.keyboard.press('x');
    await expect(panel).toBeVisible();
    // Esc closes it; focus goes back to the title.
    await p.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(title).toBeFocused();

    // The tabs are one Tab stop: ← → (h l) move along them, Enter picks.
    await p.keyboard.press('Enter');
    await expect(here).toBeFocused();
    const contentsTab = panel.getByRole('tab', { name: 'Contents' });
    const booksTab = panel.getByRole('tab', { name: 'Books' });
    await tabTo(p, contentsTab, true);
    await expect(booksTab).toHaveAttribute('tabindex', '-1');
    await p.keyboard.press('l');
    await expect(booksTab).toBeFocused();
    await p.keyboard.press('Enter');
    await expect(booksTab).toHaveAttribute('aria-selected', 'true');
    // The book list is one Tab stop too; j k move along it.
    const reading = panel.getByRole('button', { name: /قصص النبيين/ });
    await tabTo(p, reading);
    await p.keyboard.press('j');
    await expect(reading).not.toBeFocused();
    await p.keyboard.press('k');
    await expect(reading).toBeFocused();
    // Enter on a book: its contents, focus on where you are.
    await p.keyboard.press('Enter');
    await expect(here).toBeFocused();
    await p.screenshot({ path: 'test-results/kb-contents.png' });
    // l, Enter: the next sentence.
    await p.keyboard.press('l');
    await p.keyboard.press('Enter');
    await expect(p).toHaveURL(/\/books\/qisas\/2$/);
    await expect(panel).toHaveCount(0);

    // ---- Settings: focus goes in, Tab stays in, no editor key fires, Esc gives focus back.
    await expect(host.locator('[data-nav]').first()).toBeVisible();
    const gear = p.getByRole('button', { name: 'Settings' });
    await tabTo(p, gear);
    await p.keyboard.press('Enter');
    const settings = p.getByRole('dialog', { name: 'Settings' });
    await expect(settings.getByRole('switch', { name: 'Suggestions' })).toBeFocused();
    for (let i = 0; i < 4; i++) await p.keyboard.press('Tab');
    expect(await settings.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await p.keyboard.press('Escape');
    await expect(settings).toHaveCount(0);
    await expect(gear).toBeFocused();
    await p.keyboard.press('Enter');
    await tabTo(p, settings.getByRole('link', { name: 'Open' }));
    await p.keyboard.press('Enter');
    await expect(p).toHaveURL(/\/terms$/);

    // ---- My terms: search first; Esc clears, then leaves for the list; ↓ and k; / comes back.
    const search = p.getByRole('searchbox', { name: 'Search your terms' });
    await expect(search).toBeFocused();
    await p.keyboard.type('zzq');
    await expect(p.getByText('Nothing matches “zzq”.')).toBeVisible();
    await p.keyboard.press('Escape');
    await expect(search).toHaveValue('');
    await expect(search).toBeFocused();
    const edit = p.getByRole('button', { name: 'Edit تركيب المفاتيح' });
    await p.keyboard.press('Escape');
    await expect(edit).toBeFocused();
    await p.keyboard.press('k');
    await expect(search).toBeFocused();
    await p.keyboard.type('keys');
    await p.keyboard.press('ArrowDown');
    await expect(edit).toBeFocused();
    // Edit: focus goes into the form; Esc leaves the field, Esc again cancels and gives it back.
    await p.keyboard.press('Enter');
    const form = p.getByRole('form', { name: 'Term' });
    await expect(form.getByRole('textbox', { name: 'Arabic name' })).toBeFocused();
    await expect(form.getByText('Edit term')).toBeVisible();
    await p.keyboard.press('Escape');
    await expect(form).toBeFocused();
    await p.keyboard.press('Escape');
    await expect(form.getByText('New term')).toBeVisible();
    await expect(edit).toBeFocused();
    await p.keyboard.press('/');
    await expect(search).toBeFocused();

    // ---- Back to the sentence, then More → Vocab banks.
    await tabTo(p, p.getByRole('link', { name: /^Back to/ }), true);
    await p.keyboard.press('Enter');
    await expect(p).toHaveURL(/\/books\/qisas\/2$/);
    await tabTo(p, editorMore(p));
    await p.keyboard.press('Enter');
    await tabTo(p, editorActions(p).getByRole('link', { name: 'Vocab banks', exact: true }));
    await p.keyboard.press('Enter');
    await expect(p).toHaveURL(/\/vocab\/isms$/);

    // ---- Vocab: the same search rules; ↓ into the entries; an entry's panel gives focus back.
    const vsearch = p.getByRole('searchbox', { name: 'Search the vocab bank' });
    await expect(vsearch).toBeFocused();
    await p.keyboard.type('book');
    const word = p.getByRole('button', { name: 'كِتَاب' });
    // The bank loads after the page opens: ↓ needs a result to go to.
    await expect(word).toBeVisible();
    await p.keyboard.press('ArrowDown');
    await expect(word).toBeFocused();
    await p.keyboard.press('Enter');
    const entry = p.getByRole('region', { name: 'Entry: كِتَاب' });
    await expect(entry).toBeVisible();
    await tabTo(p, entry.getByRole('textbox').first());
    await p.keyboard.press('Escape');
    await expect(entry).toBeFocused();
    await p.keyboard.press('Escape');
    await expect(entry).toHaveCount(0);
    await expect(word).toBeFocused();
    await p.keyboard.press('/');
    await expect(vsearch).toBeFocused();
    await p.keyboard.press('Escape');
    await expect(vsearch).toHaveValue('');
    // The bank tabs: one stop, l moves, Enter opens.
    await tabTo(p, p.getByRole('tab', { name: /Isms/ }));
    await p.keyboard.press('l');
    await expect(p.getByRole('tab', { name: /Verbs/ })).toBeFocused();
    await p.keyboard.press('Enter');
    await expect(p).toHaveURL(/\/vocab\/verbs$/);
    await p.screenshot({ path: 'test-results/kb-vocab.png' });
  });
});

test('menus and cards give focus back to their opener; none lets a key through', async ({
  page: p,
}) => {
  await p.goto('/preview/examples/ex01');
  const host = p.getByTestId('diagram-host');
  const tile = (t: string) =>
    host.locator('button[data-part-id]').filter({ hasText: new RegExp(`^${t}$`) });
  await expect(tile('قَرَأَ')).toBeVisible();
  await p.keyboard.press('w');
  await expect(tile('قَرَأَ')).toBeFocused();

  // More → Edit role: the picker opens on search; Escape gives focus back to More.
  const more = editorMore(p);
  const actions = editorActions(p);
  await tabTo(p, more, true);
  await p.keyboard.press('Enter');
  await expect(actions.getByRole('button', { name: 'Relate', exact: true })).toBeFocused();
  await tabTo(p, actions.getByRole('button', { name: 'Edit role', exact: true }));
  await p.keyboard.press('Enter');
  const menu = p.getByRole('dialog', { name: /^Choose the role of/ });
  await expect(menu.getByRole('combobox')).toBeFocused();
  await p.keyboard.press('Escape');
  await expect(more).toBeFocused();

  // The inspector (i on the cursor): Esc in it closes it; focus goes back to the cursor.
  await p.keyboard.press('Shift+Tab'); // off the toolbar…
  await p.keyboard.press('w'); // …a motion brings the cursor back
  await expect(host.locator('[data-nav]:focus')).toHaveCount(1);
  const cursor = host.locator('[data-nav]:focus');
  const cursorKey = await cursor.getAttribute('data-nav');
  await p.keyboard.press('i');
  const inspector = p.getByRole('region', { name: /^Inspector for/ });
  await expect(inspector).toBeVisible();
  await tabTo(p, inspector.getByRole('button', { name: 'Close the inspector' }));
  // x would erase at the cursor; inside the card it does nothing.
  await p.keyboard.press('x');
  await expect(tile('الطَّالِبُ')).toHaveAttribute('aria-label', /فاعل/);
  await p.keyboard.press('Escape');
  await expect(inspector).toHaveCount(0);
  await expect(host.locator(`[data-nav="${cursorKey}"]`)).toBeFocused();

  // More → Inspector: × also gives focus back to More.
  await tabTo(p, more, true);
  await p.keyboard.press('Enter');
  await tabTo(p, actions.getByRole('button', { name: 'Inspector', exact: true }));
  await p.keyboard.press('Enter');
  await expect(inspector).toBeVisible();
  await tabTo(p, inspector.getByRole('button', { name: 'Close the inspector' }));
  await p.keyboard.press('Enter');
  await expect(inspector).toHaveCount(0);
  await expect(more).toBeFocused();

  // Export ▾: focus on its first item; h does nothing; Tab or Esc close it and give focus back.
  const exportButton = p.getByRole('button', { name: 'Export' });
  await tabTo(p, exportButton);
  await p.keyboard.press('Enter');
  const items = p.getByRole('menu', { name: 'Export' });
  await expect(items.getByRole('menuitem').first()).toBeFocused();
  await p.keyboard.press('h');
  await expect(items.getByRole('menuitem').first()).toBeFocused();
  await p.keyboard.press('Tab');
  await expect(items).toHaveCount(0);
  await expect(exportButton).toBeFocused();
  await p.keyboard.press('Enter');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Escape');
  await expect(items).toHaveCount(0);
  await expect(exportButton).toBeFocused();
});
