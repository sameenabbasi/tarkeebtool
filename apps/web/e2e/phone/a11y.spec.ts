import { expect, type Page, test } from '@playwright/test';
import { open } from './routes.ts';
import { STATES, sheetContent, tile } from './states.ts';

/**
 * What a screen reader gets on a phone (docs/HANDOFF-mobile.md §4k; plan 6a), in every state
 * `states.ts` lists: every control has a name, the sheets are dialogs named for their menu, a
 * modal sheet hides what is behind it, and every target is big enough for a finger: 44 × 44
 * outside the diagram, and at least WCAG 2.2's 24 × 24 inside it and in the grammar map's canvas
 * (drawn to scale: the tiles are 64, the bracket labels and the map's nodes text-sized). Playwright computes the accessibility tree itself, the same in both
 * engines; VoiceOver and TalkBack read the same tree.
 */

const ROLES =
  'button|link|textbox|searchbox|combobox|listbox|option|tab|checkbox|radio|switch|menuitem|slider|spinbutton|dialog|toolbar|tablist';
/** A control in the ARIA snapshot without a name: `- button`, `- link:`, `- option [selected]`. */
const UNNAMED = new RegExp(`^\\s*- (${ROLES})(?: \\[[^\\]]*\\])*:?$`);

async function unnamed(p: Page) {
  const tree = await p.locator('body').ariaSnapshot();
  return tree.split('\n').filter((line) => UNNAMED.test(line));
}

/** Visible controls under the size, outside or inside the diagram. */
function smallTargets(p: Page, inDiagram: boolean, min: number) {
  return p.evaluate(
    ({ inDiagram, min }) => {
      const controls =
        'button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="option"]';
      return [...document.querySelectorAll<HTMLElement>(controls)]
        .filter((el) => !!el.closest('[data-diagram-scroller], .react-flow') === inDiagram)
        .filter((el) => !el.closest('.visually-hidden, [inert]'))
        .filter((el) => el.getClientRects().length > 0)
        .filter((el) => getComputedStyle(el).visibility !== 'hidden')
        .map((el) => {
          // A field inside its <label>: the label is what a finger hits (a tap there focuses it).
          const r = (
            el.matches('input, select, textarea') && el.closest('label')
              ? (el.closest('label') as HTMLElement)
              : el
          ).getBoundingClientRect();
          const name = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim();
          return { name: name.slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) };
        })
        .filter((t) => t.w < min || t.h < min);
    },
    { inDiagram, min },
  );
}

for (const s of STATES) {
  test(`${s.name}: every control has a name, every target fits a finger`, async ({ page: p }) => {
    try {
      await s.go(p);
      expect(await unnamed(p), 'controls without a name').toEqual([]);
      expect(await smallTargets(p, false, 44), 'under 44 × 44').toEqual([]);
      expect(await smallTargets(p, true, 24), 'in the diagram, under 24 × 24').toEqual([]);
    } finally {
      await s.done?.(p);
    }
  });
}

test('a label menu is a non-modal dialog named for its step; the diagram stays reachable', async ({
  page: p,
}) => {
  await open(p, '/preview/blank');
  await tile(p, 'ذَهَبْتُ').tap();
  const labelStep = sheetContent(p, /^Choose the label of ذَهَبْتُ$/);
  await expect(labelStep).toBeVisible();
  await expect(labelStep).toHaveAttribute('aria-modal', 'false');
  // The same Arabic word can be either kind: a screen reader has to tell them apart.
  await expect(
    labelStep.getByRole('option', { name: 'فعل, word type', exact: true }),
  ).toBeVisible();
  await expect(labelStep.getByRole('option', { name: 'فعل, role', exact: true })).toBeVisible();
  await labelStep.getByRole('switch', { name: 'Ask both' }).tap();
  const typeStep = sheetContent(p, /^Choose the type of ذَهَبْتُ$/);
  await expect(typeStep).toBeVisible();
  await expect(typeStep).toHaveAttribute('aria-modal', 'false');
  // Rule 11 of the label flow: the diagram is still there for a screen reader too.
  await expect(tile(p, 'مِنَ')).toBeVisible();
  const tree = await p.locator('body').ariaSnapshot();
  expect(tree).toContain('مِنَ');
  // The cursor's tile says so.
  await expect(tile(p, 'ذَهَبْتُ')).toHaveAttribute('aria-pressed', 'true');
});

/** In Chromium, the browser's own accessibility tree (what TalkBack reads): is a node with this
 * role and name exposed? Playwright's ARIA snapshot doesn't drop inert content; browsers do. */
async function exposed(p: Page, role: string, name: string) {
  const cdp = await p.context().newCDPSession(p);
  const { nodes } = (await cdp.send('Accessibility.getFullAXTree')) as {
    nodes: { ignored: boolean; role?: { value: string }; name?: { value: string } }[];
  };
  await cdp.detach();
  return nodes.some((n) => !n.ignored && n.role?.value === role && n.name?.value === name);
}

test('a full-height sheet is modal: what is behind it leaves the tree, focus comes back', async ({
  page: p,
  browserName,
}) => {
  await open(p, '/preview/examples/ex03');
  await p.getByRole('button', { name: 'More' }).tap();
  const menu = p.getByRole('dialog', { name: 'More' });
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute('aria-modal', 'true');
  // As a modal <dialog> does: the app behind it is hidden from screen readers (aria-modal alone
  // leaves it to TalkBack's swipes), the sheet itself outside it.
  await expect(p.locator('#root')).toHaveAttribute('aria-hidden', 'true');
  expect(await menu.evaluate((el) => !document.getElementById('root')?.contains(el))).toBe(true);
  if (browserName === 'chromium') {
    expect(await exposed(p, 'toolbar', 'Analysis tools'), 'the action bar is hidden').toBe(false);
    expect(await exposed(p, 'dialog', 'More'), 'the sheet is read').toBe(true);
  }
  await menu.getByRole('button', { name: 'Close', exact: true }).tap();
  await expect(menu).toHaveCount(0);
  await expect(p.locator('#root')).not.toHaveAttribute('aria-hidden');
  await expect(p.getByRole('button', { name: 'More' }), 'focus back on ⋯').toBeFocused();
  if (browserName === 'chromium')
    expect(await exposed(p, 'toolbar', 'Analysis tools'), 'the action bar is back').toBe(true);
});

test('picking: a toolbar named "Picking words", and picked tiles say so', async ({ page: p }) => {
  await open(p, '/preview/blank');
  await p
    .getByRole('toolbar', { name: 'Analysis tools' })
    .getByRole('button', { name: 'Group', exact: true })
    .tap();
  await tile(p, 'مِنَ').tap();
  const chip = p.getByRole('toolbar', { name: 'Picking words' });
  await expect(chip).toContainText('(1)');
  await expect(tile(p, 'مِنَ')).toHaveAttribute('aria-label', /, picked$/);
  await expect(tile(p, 'البَيْتِ')).not.toHaveAttribute('aria-label', /, picked$/);
});
