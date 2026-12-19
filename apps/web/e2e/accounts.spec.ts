import { expect, type Page, test } from '@playwright/test';

const tile = (p: Page, t: string) =>
  p
    .getByTestId('diagram-host')
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });

// Starts signed out (not as the e2e learner).
test.use({ storageState: { cookies: [], origins: [] } });

test('create an account, sign out and sign back in; a new learner starts with nothing', async ({
  page: p,
}) => {
  const username = `reader_${Date.now().toString(36)}`;
  const password = 'a reader password';

  // Any address asks to sign in first, and opens once signed in.
  await p.goto('/vocab/isms');
  await expect(p.getByRole('form', { name: 'Sign in' })).toBeVisible();
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/sign-in.png` });

  await p.getByRole('button', { name: 'Create account', pressed: false }).click();
  const create = p.getByRole('form', { name: 'Create account' });
  await create.getByRole('textbox', { name: 'Username' }).fill(username);
  await create.getByLabel('Password').fill('short');
  await create.getByRole('button', { name: 'Create account' }).click();
  // The browser's own check stops a short password before it is sent.
  await expect(create).toBeVisible();
  await create.getByLabel('Password').fill(password);
  await create.getByRole('button', { name: 'Create account' }).click();

  await expect(p).toHaveURL(/\/vocab\/isms$/);
  await expect(p.getByText('Words arrive here from Notes in the editor.')).toBeVisible();

  // The editor's Settings names the account and signs out; an edit made just before (its
  // autosave not yet due) is saved first.
  await p.goto('/books/practice-sentences/1');
  await expect(p.getByText('Not started')).toBeVisible();
  await tile(p, 'المَسْجِدِ').click();
  await p
    .getByRole('dialog', { name: 'Choose the type of المَسْجِدِ' })
    .getByRole('button', { name: 'اسم', exact: true })
    .click();
  await p
    .getByRole('dialog', { name: 'Choose the label of المَسْجِدِ' })
    .getByRole('option', { name: 'مجرور, role', exact: true })
    .click();
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Settings' }).click();
  const settings = p.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByText(username)).toBeVisible();
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/settings-account.png` });
  await settings.getByRole('button', { name: 'Sign out' }).click();
  const signIn = p.getByRole('form', { name: 'Sign in' });
  await expect(signIn).toBeVisible();

  // A wrong password is refused; the right one opens the same sentence again.
  await signIn.getByRole('textbox', { name: 'Username' }).fill(username);
  await signIn.getByLabel('Password').fill('not my password');
  await signIn.getByRole('button', { name: 'Sign in' }).click();
  await expect(p.getByRole('alert')).toHaveText('Wrong username or password');
  await signIn.getByLabel('Password').fill(password);
  await signIn.getByRole('button', { name: 'Sign in' }).click();
  await expect(p).toHaveURL(/\/books\/practice-sentences\/1$/);
  await expect(p.getByText('1 of 5 parts labelled')).toBeVisible();
  await expect(tile(p, 'المَسْجِدِ')).toHaveAccessibleName('المَسْجِدِ, اسم, مجرور');
});
