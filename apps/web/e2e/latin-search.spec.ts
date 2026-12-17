import { expect, type Page, test } from '@playwright/test';

// Latin-keyboard search on the Grammar map (docs/latin-search.md): a query typed in Latin letters
// is also read as Arabic, so a learner without an Arabic keyboard finds فاعل by `fa3l`. The map is
// the one page the search needs no account for; the menus share the same core search and key rule
// (3 and 7 are letters of the scheme, so they type once a query has begun).

const node = (p: Page, id: string) =>
  p.locator(`.react-flow__node[data-id="${id}"] button`).first();
const search = (p: Page) => p.getByRole('combobox', { name: 'Search the grammar' });
const first = (p: Page) => p.getByRole('option').first();

/** The map, folded, with the search focused and nothing typed. */
async function freshMap(p: Page) {
  await p.goto('/grammar');
  await p.evaluate(() => sessionStorage.clear());
  await p.reload();
  await expect(node(p, 'fam/umda')).toBeVisible();
  await p.locator('body').click({ position: { x: 5, y: 5 } });
  await p.keyboard.press('/');
  await expect(search(p)).toBeFocused();
}

test.describe('Latin letters in the Grammar map search', () => {
  test('fa3l is فاعل: the 3 is typed, not picked, and the role is the first result', async ({
    page: p,
  }) => {
    await freshMap(p);
    await p.keyboard.type('fa3l');
    await expect(search(p)).toHaveValue('fa3l');
    await expect(first(p)).toHaveAttribute('data-term', 'role/fail');
    await expect(p).toHaveURL(/\/grammar$/);
  });

  test('the scheme’s own capitals and spaces: mDaf ilyh, Dmyr mtSl, mf3wl bh', async ({
    page: p,
  }) => {
    await freshMap(p);
    for (const [q, term] of [
      ['mbtda', 'role/mubtada'],
      ['mDaf ilyh', 'role/mudaf_ilayh'],
      ['Dmyr mtSl', 'class/damir_muttasil'],
      ['mf3wl bh', 'role/maful_bih'],
      ['jmlh', 'cat/jumla'],
    ] as const) {
      await search(p).fill('');
      await p.keyboard.type(q);
      await expect(search(p)).toHaveValue(q);
      await expect(first(p)).toHaveAttribute('data-term', term);
    }
  });

  test('$ and * are letters of the scheme: a real Shift+4 and Shift+8 type them', async ({
    page: p,
  }) => {
    // Shift is held, as on a real keyboard; the 4 and 8 keys do not pick a result then.
    await freshMap(p);
    await p.keyboard.press('Shift+Digit4');
    await p.keyboard.type('ms');
    await expect(search(p)).toHaveValue('$ms');
    await expect(p).toHaveURL(/\/grammar$/);
    await freshMap(p);
    await p.keyboard.press('Shift+Digit8');
    await p.keyboard.type('kr');
    await expect(search(p)).toHaveValue('*kr');
  });

  test('digits pick in an empty field; once a query has begun 3 and 7 type, the others pick', async ({
    page: p,
  }) => {
    await freshMap(p);
    // The empty field suggests four terms; its 3 picks the third (جملة).
    await expect(p.getByRole('option')).toHaveCount(4);
    await p.keyboard.press('3');
    await expect(p).toHaveURL(/\/grammar\/focus\/cat\/jumla$/);

    // A query has begun: 3 and 7 are typed (a7 is ا+ح) ...
    await freshMap(p);
    await p.keyboard.type('a');
    await p.keyboard.press('7');
    await expect(search(p)).toHaveValue('a7');
    await expect(p).toHaveURL(/\/grammar$/);
    // ... and the other digits still pick: type fa, press 1.
    await freshMap(p);
    await p.keyboard.type('fa');
    await expect(first(p)).toHaveAttribute('data-term', 'role/fail');
    await p.keyboard.press('1');
    await expect(p).toHaveURL(/\/grammar\/focus\/role\/fail$/);
  });

  test('while a query is typed, the hints of rows 3 and 7 give way to a gap', async ({
    page: p,
  }) => {
    await freshMap(p);
    await p.keyboard.type('jmlh');
    await expect(first(p)).toBeVisible();
    const hints = await p
      .getByRole('option')
      .evaluateAll((rows) =>
        rows.slice(0, 9).map((r) => r.querySelector('kbd')?.textContent ?? '·'),
      );
    expect(hints).toEqual(['1', '2', '·', '4', '5', '6', '·', '8', '9']);
  });

  test('the field leaves case and spelling alone: d is not D', async ({ page: p }) => {
    await freshMap(p);
    await expect(search(p)).toHaveAttribute('autocapitalize', 'none');
    await expect(search(p)).toHaveAttribute('autocorrect', 'off');
  });

  test('a miss says how the query was read; English and transliteration are unchanged', async ({
    page: p,
  }) => {
    await freshMap(p);
    await p.keyboard.type('zzqx');
    await expect(p.getByRole('status').filter({ hasText: 'Nothing called' })).toContainText(
      'Read as زقخ.',
    );
    await search(p).fill('');
    await p.keyboard.type('subject-less'); // a c: not a transliteration, so no reading
    await expect(p.getByRole('status').filter({ hasText: 'Nothing called' })).not.toContainText(
      'Read as',
    );
    await search(p).fill('');
    await p.keyboard.type('direct object');
    await expect(first(p)).toHaveAttribute('data-term', 'role/maful_bih');
    await search(p).fill('');
    await p.keyboard.type('majoor');
    await expect(p.getByText('Close matches for “majoor”')).toBeVisible();
  });
});
