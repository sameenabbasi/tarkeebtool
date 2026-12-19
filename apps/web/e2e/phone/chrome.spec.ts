import { expect, type Page, test } from '@playwright/test';
import { open } from './routes.ts';

/**
 * The editor's chrome on a phone (docs/HANDOFF-mobile.md §3a, phase 2): the app bar and ⋯ instead
 * of the toolbar, the action bar at the bottom, no corner buttons, the picking chip, and every
 * control at least 44 × 44. With SHOTS=<folder> (phone project only) it also saves the states the
 * design canvas shows: ⋯ open, picking, complete.
 */

const EDITORS = [
  { name: 'book', path: '/books/spec-examples/1' },
  { name: 'readings', path: '/preview/examples/ex03' },
  { name: 'complete', path: '/preview/examples/ex01' },
  { name: 'blank', path: '/preview/blank' },
] as const;

const VERBS = ['Split', 'Group', 'Relate', 'Implicit', 'Erase', 'Undo', 'Redo'];
const MORE = [
  'Notes',
  'Inspector',
  'Relations',
  'Reading',
  'Export',
  'Vocab bank',
  'Library',
  'How it works',
  'Settings',
];

// Screenshots for the design canvas are taken at its phone frames' size.
test.beforeEach(async ({ page }, info) => {
  if (process.env.SHOTS && info.project.name === 'phone') {
    await page.setViewportSize({ width: 390, height: 844 });
  }
});

const actionBar = (page: Page) => page.getByRole('toolbar', { name: 'Analysis tools' });

/** Visible controls outside the diagram (phase 3's) smaller than 44 × 44. */
function smallTargets(page: Page) {
  return page.evaluate(() => {
    const controls = 'button, a[href], input, select, textarea, [role="button"], [role="tab"]';
    return [...document.querySelectorAll<HTMLElement>(controls)]
      .filter((el) => !el.closest('[data-diagram-scroller], .visually-hidden, [inert]'))
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => {
        const r = el.getBoundingClientRect();
        const name = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim();
        return { name: name.slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) };
      })
      .filter((t) => t.w < 44 || t.h < 44);
  });
}

async function shot(page: Page, name: string) {
  if (!process.env.SHOTS || test.info().project.name !== 'phone') return;
  await page.waitForTimeout(400); // let the entrances settle
  // Playwright's click scrolls the page to reach a control in the sticky app bar (a finger or a
  // mouse doesn't): shoot from the top, as a learner sees it.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${process.env.SHOTS}/chrome-${name}.png` });
}

test('the app bar and the action bar replace the toolbar', async ({ page }) => {
  await open(page, '/books/spec-examples/1');
  await expect(page.getByRole('navigation', { name: 'Sentences' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'More' })).toBeVisible();
  // The wide toolbar's Select, type switch and Role ▾ are not drawn.
  await expect(page.getByRole('button', { name: 'Select' })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Word type' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Role', exact: true })).toHaveCount(0);

  const bar = actionBar(page);
  await expect(bar).toBeVisible();
  for (const name of VERBS) {
    await expect(bar.getByRole('button', { name, exact: true })).toBeVisible();
  }
  // At the bottom of the screen, in thumb reach.
  const box = await bar.boundingBox();
  const height = page.viewportSize()?.height ?? 0;
  expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(height);
});

test('no corner buttons on a phone', async ({ page }) => {
  for (const { path } of EDITORS) {
    await open(page, path);
    await expect(actionBar(page)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Library' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'How Tarkeeb works' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Settings' })).toHaveCount(0);
  }
});

for (const { name, path } of EDITORS) {
  test(`every control in the editor is at least 44 × 44 (${name})`, async ({ page }) => {
    await open(page, path);
    expect(await smallTargets(page)).toEqual([]);
    await page.getByRole('button', { name: 'More' }).click();
    await expect(page.getByRole('dialog', { name: 'More' })).toBeVisible();
    expect(await smallTargets(page)).toEqual([]);
    if (name === 'readings') await shot(page, 'more');
  });
}

test('⋯ opens and lists its items', async ({ page }) => {
  await open(page, '/preview/examples/ex03');
  const more = page.getByRole('button', { name: 'More' });
  await more.click();
  const menu = page.getByRole('dialog', { name: 'More' });
  for (const name of MORE) {
    await expect(
      menu.getByRole('button', { name }).or(menu.getByRole('link', { name })),
    ).toBeVisible();
  }
  // Settings opens as a page of the menu; Back returns to the list, on the Settings row.
  await menu.getByRole('button', { name: /^Settings/ }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByRole('switch', { name: 'Suggestions' })).toBeVisible();
  await expect(settings.getByRole('switch', { name: 'Generated text' })).toBeVisible();
  expect(await smallTargets(page)).toEqual([]);
  await shot(page, 'more-settings');
  await settings.getByRole('button', { name: 'Back to the menu' }).click();
  await expect(menu.getByRole('button', { name: /^Settings/ })).toBeFocused();
  // The reading: a page of its own; picking one closes the menu.
  await menu.getByRole('button', { name: /^Reading/ }).click();
  const readings = page.getByRole('radiogroup', { name: 'Reading' });
  await expect(readings.getByRole('radio')).not.toHaveCount(0);
  await readings.getByRole('radio', { name: 'Custom choices' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(more).toBeFocused();
  // How it works opens the modal; Relations turns the arcs on.
  await more.click();
  await menu.getByRole('button', { name: /^Relations/ }).click();
  await more.click();
  await expect(menu.getByRole('button', { name: /^Relations/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await menu.getByRole('button', { name: /^How it works/ }).click();
  await expect(page.getByRole('dialog', { name: /How Tarkeeb works/ })).toBeVisible();
});

test('picking words: the chip above the action bar', async ({ page }) => {
  await open(page, '/preview/blank');
  const bar = actionBar(page);
  await bar.getByRole('button', { name: 'Group', exact: true }).click();
  await expect(bar.getByRole('button', { name: 'Group', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const chip = page.getByRole('toolbar', { name: 'Picking words' });
  await expect(chip).toContainText('PICKING (0)');
  await expect(chip.getByRole('button', { name: 'Group them' })).toBeDisabled();
  const words = page.locator('[data-diagram-scroller] [data-part-id]');
  await words.nth(0).click();
  await words.nth(1).click();
  await expect(chip).toContainText('PICKING (2)');
  await expect(chip.getByRole('button', { name: 'Group them' })).toBeEnabled();
  // Above the action bar, clear of it.
  const c = await chip.boundingBox();
  const b = await bar.boundingBox();
  expect((c?.y ?? 0) + (c?.height ?? 0)).toBeLessThanOrEqual(b?.y ?? 0);
  expect(await smallTargets(page)).toEqual([]);
  await shot(page, 'picking');

  // Cancel leaves picking, and Group is let go.
  await chip.getByRole('button', { name: 'Cancel' }).click();
  await expect(chip).toHaveCount(0);
  await expect(bar.getByRole('button', { name: 'Group', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  // Group them opens the group's menu; the action bar slides away under it.
  await bar.getByRole('button', { name: 'Group', exact: true }).click();
  await words.nth(0).click();
  await words.nth(1).click();
  await chip.getByRole('button', { name: 'Group them' }).click();
  await expect(page.locator('[data-action-bar]')).toHaveAttribute('data-hidden', 'true');
  await expect(chip).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-action-bar]')).not.toHaveAttribute('data-hidden');
});

test('a waiting tool is put down by a second tap', async ({ page }) => {
  await open(page, '/preview/blank');
  const split = actionBar(page).getByRole('button', { name: 'Split', exact: true });
  await split.click();
  await expect(split).toHaveAttribute('aria-pressed', 'true');
  await split.click();
  await expect(split).toHaveAttribute('aria-pressed', 'false');
});

test('complete: Next is the filled button', async ({ page }) => {
  await open(page, '/books/spec-examples/1');
  await shot(page, 'book');
  await open(page, '/preview/examples/ex01');
  await expect(page.getByText('Complete', { exact: true })).toBeVisible();
  await shot(page, 'complete');
});
