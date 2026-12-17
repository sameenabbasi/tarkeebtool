import { expect, type Page, test } from '@playwright/test';

// The book flow (design canvas, page "Book flow"), as a learner with no work yet: the Library,
// the Contents panel under the toolbar's title, the Books tab, the corner Library button and the
// vocab bank's Back.
test.use({ storageState: { cookies: [], origins: [] } });

const shot = async (p: Page, name: string) => {
  if (!process.env.SHOTS) return;
  // Let entrances and staggers finish (the longest is under 600ms).
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};
const contentsButton = (p: Page) => p.getByRole('button', { name: /^Contents:/ });
const panel = (p: Page) => p.getByRole('dialog', { name: 'Contents' });
const tile = (p: Page, t: string) =>
  p
    .getByTestId('diagram-host')
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });

test('Library → Qiṣaṣ → contents → another book → Library → vocab → sign out', async ({
  page: p,
}) => {
  const username = `library_${Date.now().toString(36)}`;
  const res = await p.request.post('/api/auth/signup', {
    data: { username, password: 'a library password' },
  });
  expect(res.status()).toBe(201);

  // A new learner lands on the Library and starts with the first book.
  await p.goto('/');
  await expect(p.getByRole('heading', { name: 'Welcome', exact: true })).toBeVisible();
  const cont = p.getByRole('region', { name: 'Continue reading' });
  await expect(cont.getByText('Start here')).toBeVisible();
  await expect(cont.getByText('قصص النبيين')).toBeVisible();
  await expect(cont.getByText('0 of 208 sentences done')).toBeVisible();
  for (const title of ['قصص النبيين', 'Spec examples', 'Practice sentences'])
    await expect(p.getByRole('link', { name: new RegExp(title) }).last()).toBeVisible();
  await shot(p, 'library-new');
  await cont.getByRole('link', { name: 'Start' }).click();

  // The toolbar's title names the place, numbered within its part; it opens the Contents.
  await expect(p).toHaveURL(/\/books\/qisas\/1$/);
  await expect(contentsButton(p)).toHaveAccessibleName('Contents: Qisas 1, Sentence 1 of 2');
  await contentsButton(p).click();
  await expect(panel(p)).toBeVisible();
  await expect(panel(p).getByRole('button', { name: /سيّدنا إبراهيم/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await panel(p)
    .getByRole('button', { name: /^1\.4 / })
    .click();
  await panel(p).getByRole('button', { name: 'Sentence 3, not started' }).last().click();
  await expect(p).toHaveURL(/\/books\/qisas\/38$/);
  await expect(panel(p)).toHaveCount(0);
  await expect(contentsButton(p)).toHaveAccessibleName('Contents: Qisas 1.4, Sentence 3 of 17');
  await expect(p.getByRole('heading', { name: 'Sentence 3', exact: true })).toBeVisible();

  // › steps on through the book.
  await p.getByRole('link', { name: 'Next sentence' }).click();
  await expect(p).toHaveURL(/\/books\/qisas\/39$/);
  await expect(contentsButton(p)).toHaveAccessibleName(/Sentence 4 of 17$/);

  // Giving إبراهيم a word type is enough to mark the current sentence as started.
  await tile(p, 'إبراهيم').click();
  await p
    .getByRole('dialog', { name: 'Choose the label of إبراهيم' })
    .getByRole('option', { name: 'اسم, word type', exact: true })
    .click();
  await p.keyboard.press('Escape');
  await expect(p.getByText('Saved', { exact: true })).toBeVisible();
  await contentsButton(p).click();
  await expect(
    panel(p).getByRole('button', { name: 'Sentence 4, started, where you are' }),
  ).toBeVisible();
  await shot(p, 'contents');

  // The Books tab switches book; its contents offer to go there.
  await panel(p).getByRole('tab', { name: 'Books' }).click();
  await expect(panel(p).getByText('Pick a book to see its contents.')).toBeVisible();
  await shot(p, 'contents-books');
  await panel(p)
    .getByRole('button', { name: /Spec examples/ })
    .click();
  // Never opened: no "where you are" in it yet.
  await expect(panel(p).getByRole('button', { name: /^Sentence 1, done$/ })).toBeVisible();
  await expect(panel(p).locator('[aria-current]')).toHaveCount(0);
  await panel(p)
    .getByRole('button', { name: /at Spec examples ex01/ })
    .click();
  await expect(p).toHaveURL(/\/books\/spec-examples\/1$/);

  // The corner's Library button; Continue now opens the book read last, and each book card
  // opens where the learner was in it.
  await p.getByRole('link', { name: 'Library' }).click();
  await expect(p.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect(cont.getByText('Continue where you left off')).toBeVisible();
  await expect(cont.getByText('Spec examples')).toBeVisible();
  await shot(p, 'library');
  await p
    .getByRole('link', { name: /قصص النبيين/ })
    .last()
    .click();
  await expect(p).toHaveURL(/\/books\/qisas\/39$/);
  await p.getByRole('link', { name: 'Library' }).click();

  // The vocab bank, opened from the Library, goes back there.
  await p.getByRole('link', { name: /Verbs/ }).click();
  await expect(p).toHaveURL(/\/vocab\/verbs$/);
  await p.getByRole('tab', { name: /Isms/ }).click();
  await p.getByRole('link', { name: 'Back to the library' }).click();
  await expect(p).toHaveURL(/\/$/);

  // The account menu signs out; signing in again opens the Library.
  await p.getByRole('button', { name: 'Account' }).click();
  await expect(p.getByRole('dialog', { name: 'Account' }).getByText(username)).toBeVisible();
  await p.getByRole('button', { name: 'Sign out' }).click();
  const signIn = p.getByRole('form', { name: 'Sign in' });
  await expect(signIn).toBeVisible();
  await signIn.getByRole('textbox', { name: 'Username' }).fill(username);
  await signIn.getByLabel('Password').fill('a library password');
  await signIn.getByRole('button', { name: 'Sign in' }).click();
  await expect(p.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
});
