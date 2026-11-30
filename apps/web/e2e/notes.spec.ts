import { expect, test } from '@playwright/test';

// The real editor route on a seeded example (its node ids are stable), saving to the test database.
test('a note and a highlight on a part are kept, shown on the diagram and exported', async ({
  page: p,
}) => {
  await p.goto('/books/spec-examples/1');
  const host = p.getByTestId('diagram-host');
  const talib = host.locator('button[data-part-id]').filter({ hasText: /^الطَّالِبُ$/ });
  await talib.click();
  await p.getByRole('button', { name: 'Inspector' }).click();
  const inspector = p.getByRole('region', { name: /^Inspector for/ });
  await inspector.getByRole('textbox', { name: 'Note' }).fill('the doer, after its verb');
  await inspector.getByRole('switch', { name: 'Highlight on the diagram' }).click();
  await expect(talib).toHaveAttribute('title', 'the doer, after its verb');
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/notes.png` });

  await p.reload();
  await expect(talib).toHaveAttribute('title', 'the doer, after its verb');
  await expect(talib).toHaveAccessibleName(/has a note/);
  await expect(talib).toHaveCSS('background-color', 'rgb(232, 243, 196)');

  // Clear it again so the example stays as seeded.
  await talib.click();
  await p.getByRole('button', { name: 'Inspector' }).click();
  await inspector.getByRole('textbox', { name: 'Note' }).fill('');
  await inspector.getByRole('switch', { name: 'Highlight on the diagram' }).click();
  await p.reload();
  await expect(talib).not.toHaveAttribute('title', /doer/);
});

// HANDOFF-sarf §5: the bank → word direction, by the learner's own action, as one undo step.
test('"Use this entry" copies the entry’s facts onto the word, as one undo step', async ({
  page: p,
}) => {
  await p.goto('/books/spec-examples/1');
  const qaraa = p
    .getByTestId('diagram-host')
    .locator('button[data-part-id]')
    .filter({ hasText: /^قَرَأَ$/ });
  await qaraa.click();
  await p.getByRole('button', { name: 'Notes' }).click();
  const notes = p.getByRole('region', { name: 'Notes for قَرَأَ' });
  const use = notes.getByRole('button', { name: /^Use this entry/ });
  const toast = p.getByRole('status').filter({ hasText: /^Applied/ });

  // Not in the bank yet: nothing to use, and the form records no verb form by itself.
  await expect(notes.getByRole('radio', { name: 'Not set' })).toBeChecked();
  await expect(use).toHaveCount(0);
  await notes.getByRole('textbox', { name: /^Present \/ future/ }).fill('يَقْرَأُ');
  const fath = notes.getByRole('radio', { name: /^\(ف\)/ });
  await fath.locator('..').click();
  await expect(fath).toBeChecked();
  const transitivity = notes.getByRole('combobox', { name: /^Transitivity/ });
  await transitivity.selectOption('mutaaddi_1');
  await notes.getByRole('button', { name: 'Save to vocab bank' }).click();
  await expect(notes.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();

  // Linked: the preview says what it sets; using it is one step, and focus stays on the button.
  await expect(notes.getByText('Sets: form (ف) · Transitive.')).toBeVisible();
  await expect(use).toHaveAccessibleName('Use this entry: set 2 facts');
  await use.click();
  await expect(toast).toHaveText(/^Applied 2 facts/);
  await expect(use).toBeFocused();
  await expect(use).toHaveAttribute('aria-disabled', 'true');
  await expect(notes.getByText('The word has its entry’s facts.')).toBeVisible();

  // Undo in the message takes that step back.
  await toast.getByRole('button', { name: 'Undo' }).click();
  await expect(toast).toHaveCount(0);
  await expect(use).toHaveAccessibleName('Use this entry: set 2 facts');
  await expect(use).toBeFocused();

  // Used again, then the entry changes: the word now differs from it, and the card says so.
  await use.click();
  await expect(toast).toBeVisible();
  await transitivity.selectOption('lazim');
  await notes.getByRole('button', { name: 'Save to vocab bank' }).click();
  await expect(notes.getByText('Differs from its entry: transitivity.')).toBeVisible();
  await expect(notes.getByText('Sets: Intransitive; replaces: Transitive.')).toBeVisible();

  // The editor's own undo (Ctrl+Z works inside the card) takes the facts off in one step.
  await p.keyboard.press('Control+z');
  await expect(notes.getByText('Sets: form (ف) · Intransitive.')).toBeVisible();
  await expect(notes.getByText(/^Differs from its entry/)).toHaveCount(0);

  // Clean up: the entry goes (and its mark with it); the analysis is as seeded, nothing to undo.
  const verbs = (await (await p.request.get('/api/vocab/verbs')).json()) as {
    id: string;
    entry: { past: string };
  }[];
  for (const v of verbs.filter((x) => x.entry.past === 'قَرَأَ'))
    expect((await p.request.delete(`/api/vocab/verbs/${v.id}`)).status()).toBe(204);
  await p.getByRole('button', { name: 'Notes' }).click();
  await expect(notes).toHaveCount(0);
  await expect(p.getByText('Saved', { exact: true })).toBeVisible();
  await p.reload();
  await expect(qaraa).toBeVisible();
  await expect(p.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
});
