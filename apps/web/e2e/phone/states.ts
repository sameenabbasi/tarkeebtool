import { expect, type Page } from '@playwright/test';
import { open, ROUTES } from './routes.ts';

/**
 * Every screen a phone shows, at rest and with each sheet and menu open, for the checks that walk
 * them all (phase 6: `a11y.spec.ts`, and audits run by hand). Each `go` opens the page, brings up
 * the state and waits for its entrances to settle.
 */

const host = (p: Page) => p.getByTestId('diagram-host');
export const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
/** A label menu's content in the sheet, not one leaving. */
export const sheetContent = (p: Page, name: RegExp) =>
  p.locator('[data-sheet-content]:not([inert])').and(p.getByRole('dialog', { name }));
/** Past the sheet's 300 ms entrance and the advance's 380. */
const settle = (p: Page) => p.waitForTimeout(450);

async function fromMore(p: Page, row: RegExp) {
  await p.getByRole('button', { name: 'More' }).tap();
  const menu = p.getByRole('dialog', { name: 'More' });
  await expect(menu).toBeVisible();
  await menu.getByRole('button', { name: row }).tap();
}

export interface State {
  name: string;
  go: (p: Page) => Promise<void>;
  /** Takes away what `go` made (a vocab entry), so the states leave the learner as they were. */
  done?: (p: Page) => Promise<void>;
}

/** A verb entry with recorded facts, optionally linked to قَرَأَ of spec example 1 (ex01:n1). */
async function verbEntry(p: Page, linked: boolean): Promise<string> {
  let occurrence: { sentenceId: string; nodeId: string } | undefined;
  if (linked) {
    const s = await (await p.request.get('/api/books/spec-examples/sentences/1')).json();
    occurrence = { sentenceId: s.sentence.id, nodeId: 'ex01:n1' };
  }
  const res = await p.request.post('/api/vocab/verbs', {
    data: {
      entry: {
        past: 'قَرَأَ',
        present: 'يَقْرَأُ',
        english: 'to read (phone state)',
        root: ['ق', 'ر', 'أ'],
        facts: { 'attr/verb_form': 'bab/a_a', 'attr/transitivity': 'mutaaddi_1' },
      },
      occurrence,
    },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()).id;
}
const made: string[] = [];
const removeMade = async (p: Page) => {
  for (const id of made.splice(0)) await p.request.delete(`/api/vocab/verbs/${id}`);
};

export const STATES: State[] = [
  ...ROUTES.map(({ name, path }) => ({
    name,
    go: async (p: Page) => {
      await open(p, path);
      await settle(p);
    },
  })),
  {
    name: 'label sheet',
    go: async (p) => {
      await open(p, '/preview/blank');
      await tile(p, 'ذَهَبْتُ').tap();
      await expect(sheetContent(p, /^Choose the label of ذَهَبْتُ$/)).toBeVisible();
      await settle(p);
    },
  },
  {
    // A finished verb gets a fourth control in the footer: Form. The first tap only selects it.
    name: 'label sheet with Form',
    go: async (p) => {
      await open(p, '/preview/examples/ex01');
      const verb = tile(p, 'قَرَأَ');
      const label = sheetContent(p, /^Choose the label of قَرَأَ$/);
      await verb.tap();
      await expect(verb).toHaveAttribute('aria-pressed', 'true');
      await expect(label).toHaveCount(0);
      await verb.tap();
      await expect(label.getByRole('button', { name: 'Form', exact: true })).toBeVisible();
      await expect(label.getByRole('button', { name: 'Leave out' })).toBeDisabled();
      await settle(p);
    },
  },
  {
    name: 'type sheet',
    go: async (p) => {
      await open(p, '/preview/blank');
      await tile(p, 'ذَهَبْتُ').tap();
      await sheetContent(p, /^Choose the label of ذَهَبْتُ$/)
        .getByRole('switch', { name: 'Ask both' })
        .tap();
      await expect(sheetContent(p, /^Choose the type of ذَهَبْتُ$/)).toBeVisible();
      await settle(p);
    },
  },
  {
    name: 'role sheet',
    go: async (p) => {
      await open(p, '/preview/blank');
      await tile(p, 'مِنَ').tap();
      await sheetContent(p, /^Choose the label of مِنَ$/)
        .getByRole('switch', { name: 'Ask both' })
        .tap();
      await sheetContent(p, /^Choose the type of مِنَ$/)
        .getByRole('button', { name: 'حرف particle', exact: true })
        .tap();
      await expect(sheetContent(p, /^Choose the role of مِنَ$/)).toBeVisible();
      await settle(p);
    },
  },
  {
    name: 'split sheet',
    go: async (p) => {
      await open(p, '/preview/blank');
      await tile(p, 'ذَهَبْتُ').tap();
      await sheetContent(p, /^Choose the label of ذَهَبْتُ$/)
        .getByRole('button', { name: 'Split', exact: true })
        .tap();
      await expect(sheetContent(p, /^Split ذَهَبْتُ into parts$/)).toBeVisible();
      await settle(p);
    },
  },
  {
    name: 'picking',
    go: async (p) => {
      await open(p, '/preview/blank');
      await p
        .getByRole('toolbar', { name: 'Analysis tools' })
        .getByRole('button', { name: 'Group', exact: true })
        .tap();
      await tile(p, 'مِنَ').tap();
      await tile(p, 'البَيْتِ').tap();
      await expect(p.getByRole('toolbar', { name: 'Picking words' })).toContainText('(2)');
      await settle(p);
    },
  },
  {
    name: 'more',
    go: async (p) => {
      await open(p, '/preview/examples/ex03');
      await p.getByRole('button', { name: 'More' }).tap();
      await expect(p.getByRole('dialog', { name: 'More' })).toBeVisible();
      await settle(p);
    },
  },
  {
    name: 'inspector',
    go: async (p) => {
      await open(p, '/preview/examples/ex01');
      await host(p).locator('button[data-part-id]').first().tap();
      await fromMore(p, /^Inspector/);
      await expect(p.getByRole('dialog', { name: /^Inspector/ })).toBeVisible();
      await settle(p);
    },
  },
  {
    // The Inspector's sections (docs/HANDOFF-sarf.md §4): a مضارع's ṣīgha grid at its compact
    // size, and the dictionary opened (its letter boxes).
    name: 'inspector sections',
    go: async (p) => {
      await open(p, '/preview/examples/ex03');
      await tile(p, 'أُقْسِمُ').tap();
      await fromMore(p, /^Inspector/);
      const sheet = p.getByRole('dialog', { name: /^Inspector/ });
      await expect(sheet.getByRole('grid', { name: /^الصيغة/ })).toBeVisible();
      await sheet.getByRole('button', { name: /^المعجم/ }).tap();
      await expect(sheet.getByRole('region', { name: /^المعجم/ })).toBeVisible();
      await settle(p);
    },
  },
  {
    // The ṣarf pass in the label sheet (docs/HANDOFF-sarf.md §2f): a verb's rows and its grid.
    name: 'word forms sheet',
    go: async (p) => {
      await open(p, '/preview/examples/ex01');
      await fromMore(p, /^Word forms/);
      await expect(sheetContent(p, /^Word forms of قَرَأَ$/)).toBeVisible();
      await settle(p);
    },
  },
  {
    // …and a noun's, with Other kinds… open (its search waits for a tap).
    name: 'word forms sheet, a noun',
    go: async (p) => {
      await open(p, '/preview/examples/ex01');
      await fromMore(p, /^Word forms/);
      const verb = sheetContent(p, /^Word forms of قَرَأَ$/);
      await verb.getByRole('button', { name: 'Skip' }).tap();
      const noun = sheetContent(p, /^Word forms of الطَّالِبُ$/);
      await expect(noun).toBeVisible();
      await noun.getByRole('button', { name: 'Other kinds…' }).tap();
      await expect(noun.getByRole('combobox', { name: 'Other kinds' })).toBeVisible();
      await settle(p);
    },
  },
  {
    name: 'notes',
    go: async (p) => {
      await open(p, '/preview/examples/ex01');
      await host(p).locator('button[data-part-id]').first().tap();
      await fromMore(p, /^Notes/);
      await expect(p.getByRole('dialog', { name: /^Notes/ })).toBeVisible();
      await settle(p);
    },
  },
  {
    // The generated text's third tab, empty (docs/HANDOFF-sarf.md §6): three tabs in one row.
    name: 'sarf tab',
    go: async (p) => {
      await open(p, '/preview/examples/ex01');
      const tab = p.getByRole('tab', { name: /Sarf/ });
      await tab.scrollIntoViewIfNeeded();
      await tab.tap();
      await expect(p.getByText(/^No word has its form recorded yet/)).toBeVisible();
      await settle(p);
    },
  },
  {
    // The grammar map's Ṣarf view (docs/HANDOFF-sarf.md §7): a tap on a verb form opens its
    // principal parts in a full-height sheet.
    name: 'verb form sheet',
    go: async (p) => {
      await open(p, '/grammar/sarf');
      await p.locator('.react-flow__node[data-id="bab/a_i"] button').tap();
      await expect(p.getByRole('dialog', { name: /^Verb form \(ض\)/ })).toBeVisible();
      await settle(p);
    },
  },
  {
    // HANDOFF-sarf §5: the word is linked to an entry whose facts it lacks.
    name: 'notes with Use this entry',
    go: async (p) => {
      made.push(await verbEntry(p, true));
      await open(p, '/books/spec-examples/1');
      // Linked, its tile also says "in vocab bank": find it by its part.
      await host(p).locator('button[data-part-id="ex01:n1"]').tap();
      await fromMore(p, /^Notes/);
      const sheet = p.getByRole('dialog', { name: /^Notes/ });
      await expect(sheet.getByRole('button', { name: /^Use this entry: set/ })).toBeVisible();
      await settle(p);
    },
    done: removeMade,
  },
  {
    // HANDOFF-sarf §8d: a verb's card with its form and facts, opened on its tables.
    name: 'vocab card with its form',
    go: async (p) => {
      made.push(await verbEntry(p, false));
      await open(p, '/vocab/verbs');
      const card = p.getByRole('button', { name: 'Edit قَرَأَ' }).last();
      await card.tap();
      const entry = p.getByRole('region', { name: 'Entry: قَرَأَ' });
      await expect(entry.getByRole('heading', { name: /^Conjugation of/ })).toBeVisible();
      await settle(p);
    },
    done: removeMade,
  },
  {
    name: 'contents',
    go: async (p) => {
      await open(p, '/books/spec-examples/1');
      await p.getByRole('button', { name: /^Contents:/ }).tap();
      await expect(p.getByRole('dialog', { name: /^Contents/ })).toBeVisible();
      await settle(p);
    },
  },
  {
    name: 'how it works',
    go: async (p) => {
      await open(p, '/preview/examples/ex01');
      await fromMore(p, /^How it works/);
      await expect(p.getByRole('dialog', { name: /How .*works/ })).toBeVisible();
      await settle(p);
    },
  },
];
