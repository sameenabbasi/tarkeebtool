import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { editorBox, expectNoPageOverflow, expectOutlinedControl } from '../editor-layout.ts';
import { open } from './routes.ts';

/**
 * The pages around the editor at phone width (docs/HANDOFF-mobile.md §3b, phase 2e): the vocab bank
 * as cards, My terms in one column, and every tap target at least 44 × 44 on the Library, the
 * banks, My terms, What's new and sign-in. The banks and My terms get a few entries first (and lose
 * them after). With SHOTS=<folder> (phone project only) it saves them with their entries.
 */

const PAGES = [
  { name: 'library', path: '/' },
  { name: 'vocab-isms', path: '/vocab/isms' },
  { name: 'vocab-verbs', path: '/vocab/verbs' },
  { name: 'vocab-particles', path: '/vocab/particles' },
  { name: 'terms', path: '/terms' },
  { name: 'whats-new', path: '/whats-new' },
] as const;

/** Visible tap targets under 44 × 44 (links inside running text are exempt, as in WCAG 2.5.8). */
function smallTargets(page: Page) {
  return page.evaluate(() => {
    const controls =
      'button, a[href], input:not([type="checkbox"]):not([type="radio"]), select, textarea, [role="button"], [role="tab"]';
    return [...document.querySelectorAll<HTMLElement>(controls)]
      .filter((el) => !el.closest('[data-diagram-scroller], .visually-hidden, [inert]'))
      .filter((el) => !(el.tagName === 'A' && el.closest('p, dd, li > span')))
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => {
        // A field inside its label is tapped anywhere on the label.
        const label = el.matches('input, select, textarea') ? el.closest('label') : null;
        const r = (label ?? el).getBoundingClientRect();
        const name = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim();
        return { name: name.slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) };
      })
      .filter((t) => t.w < 44 || t.h < 44);
  });
}

// Screenshots for the design canvas are taken at its phone frames' size.
test.beforeEach(async ({ page }, info) => {
  if (process.env.SHOTS && info.project.name === 'phone') {
    await page.setViewportSize({ width: 390, height: 844 });
  }
});

type Made = { bank: string; id: string }[];

/** A few entries in each bank and one custom term, through the API. */
async function seed(request: APIRequestContext): Promise<Made> {
  const made: Made = [];
  const add = async (bank: string, entry: object) => {
    const res = await request.post(`/api/vocab/${bank}`, { data: { entry } });
    expect(res.ok()).toBe(true);
    made.push({ bank, id: (await res.json()).id });
  };
  await add('isms', {
    singular: 'بَيْت',
    soundPlurals: [],
    brokenPlurals: ['بُيُوت'],
    english: 'house',
    root: ['ب', 'ي', 'ت'],
  });
  await add('isms', {
    singular: 'مَسْجِد',
    soundPlurals: [],
    brokenPlurals: ['مَسَاجِد'],
    english: 'mosque',
    root: ['س', 'ج', 'د'],
  });
  await add('verbs', {
    past: 'ذَهَبَ',
    present: 'يَذْهَبُ',
    masdars: ['ذَهَاب'],
    english: 'to go',
    root: ['ذ', 'ه', 'ب'],
    facts: { 'attr/verb_form': 'bab/a_a', 'attr/transitivity': 'lazim' },
  });
  await add('particles', { particle: 'مِنْ', meaning: 'from' });
  await add('particles', { particle: 'إِلَى', meaning: 'to' });
  const term = await request.put('/api/terms', {
    data: {
      id: 'user/role/sworn_by_noun',
      kind: 'role',
      ar: 'المقسم به',
      en: 'sworn-by noun',
      family: 'fam/fudla',
      case: 'jarr',
      parents: [],
    },
  });
  expect(term.ok()).toBe(true);
  return made;
}

async function unseed(request: APIRequestContext, made: Made) {
  for (const { bank, id } of made) await request.delete(`/api/vocab/${bank}/${id}`);
  await request.delete('/api/terms/role/sworn_by_noun');
}

test('every tap target on the pages is at least 44 × 44', async ({ page }) => {
  const made = await seed(page.request);
  try {
    for (const { name, path } of PAGES) {
      await open(page, path);
      expect(await smallTargets(page), name).toEqual([]);
      if (process.env.SHOTS && test.info().project.name === 'phone') {
        await page.screenshot({ path: `${process.env.SHOTS}/page-${name}.png` });
      }
    }
  } finally {
    await unseed(page.request, made);
  }
});

test('compact paper headers keep the Library links and the bank search reachable at 320px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, '/');
  const banner = page.getByRole('banner');
  const account = banner.getByRole('button', { name: 'Account' });
  const shortcuts = banner.getByRole('navigation', { name: 'Library shortcuts' });
  const news = shortcuts.getByRole('link', { name: /^What’s new/ });
  const vocab = shortcuts.getByRole('link', { name: 'Vocab bank' });
  const grammar = shortcuts.getByRole('link', { name: 'Grammar map' });
  await expect(banner).toHaveCSS('background-color', 'rgb(255, 249, 235)');
  const [top, first, second, third] = await Promise.all([
    editorBox(account),
    editorBox(news),
    editorBox(vocab),
    editorBox(grammar),
  ]);
  expect(first.y).toBeGreaterThan(top.y + top.height);
  expect(second.y).toBeCloseTo(first.y);
  expect(third.y).toBeCloseTo(first.y);
  for (const control of [account, news, vocab, grammar]) await expectOutlinedControl(control);
  await expectNoPageOverflow(page);

  await account.tap();
  const menu = banner.getByRole('dialog', { name: 'Account' });
  await expect(menu).toBeInViewport({ ratio: 1 });
  await account.tap();
  await expect(menu).toHaveCount(0);

  await vocab.tap();
  await expect(page).toHaveURL(/\/vocab\/isms$/);
  const back = banner.getByRole('link', { name: 'Back to the library' });
  const search = banner.getByRole('searchbox', { name: 'Search the vocab bank' });
  const download = banner.getByRole('button', { name: 'Export vocab bank' });
  await expect(banner).toHaveCSS('background-color', 'rgb(255, 249, 235)');
  await expect(search).not.toBeFocused();
  const [b, s, d] = await Promise.all([editorBox(back), editorBox(search), editorBox(download)]);
  expect(s.y).toBeGreaterThan(b.y + b.height);
  expect(d.y).toBeCloseTo(s.y);
  for (const control of [back, search, download]) await expectOutlinedControl(control);
  await expectNoPageOverflow(page);
  await search.tap();
  await expect(search).toBeFocused();
  await back.tap();
  await expect(page).toHaveURL(/\/$/);
});

test('the vocab bank is cards at phone width; Edit opens the entry under its card', async ({
  page,
}) => {
  const made = await seed(page.request);
  try {
    await open(page, '/vocab/isms');
    await expect(page.getByRole('table')).toHaveCount(0);
    const cards = page.getByRole('region', { name: 'Isms' });
    await expect(cards.getByText('house')).toBeVisible();
    await expect(cards.getByText('Broken plural').first()).toBeVisible();
    // No entry opens by itself; Edit opens it.
    await expect(page.getByRole('region', { name: /^Entry:/ })).toHaveCount(0);
    await cards.getByRole('button', { name: 'Edit بَيْت' }).click();
    const entry = page.getByRole('region', { name: 'Entry: بَيْت' });
    await expect(entry).toBeVisible();
    await expect(entry).toBeInViewport();
    if (process.env.SHOTS && test.info().project.name === 'phone') {
      await page.screenshot({ path: `${process.env.SHOTS}/page-vocab-entry.png` });
    }
    await entry.getByRole('button', { name: 'Close entry' }).click();
    await expect(entry).toHaveCount(0);
    // The banks: three segments.
    const banks = page.getByRole('tablist', { name: 'Vocab banks' });
    await banks.getByRole('tab', { name: /Verbs/ }).click();
    // (The desktop specs may have left a "to go" of their own in the bank.)
    const verbs = page.getByRole('region', { name: 'Verbs' });
    await expect(verbs.getByText('to go').first()).toBeVisible();
    // A verb's card names its form as the course does, and its recorded facts (HANDOFF-sarf §8d).
    const card = verbs
      .locator('div')
      .filter({ has: page.getByRole('button', { name: 'Edit ذَهَبَ' }) });
    await expect(card.last().getByText('(ف)')).toBeVisible();
    await expect(card.last().getByText('Transitivity')).toBeVisible();
    await expect(card.last().getByText('لازم')).toBeVisible();
    // Opened, the verb shows its model verb's tables, as a list on a phone.
    await verbs.getByRole('button', { name: 'Edit ذَهَبَ' }).last().click();
    const entry2 = page.getByRole('region', { name: 'Entry: ذَهَبَ' });
    await expect(entry2.getByRole('heading', { name: /^Conjugation of \(ف\)/ })).toBeVisible();
    await expect(
      entry2.getByRole('list', { name: /^Past, active/ }).getByRole('listitem'),
    ).toHaveCount(14);
    expect(await smallTargets(page)).toEqual([]);
  } finally {
    await unseed(page.request, made);
  }
});

test.describe('signed out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('sign-in: every tap target is at least 44 × 44', async ({ page }) => {
    await open(page, '/');
    await expect(page.getByRole('button', { name: 'Sign in' }).last()).toBeVisible();
    expect(await smallTargets(page)).toEqual([]);
  });
});
