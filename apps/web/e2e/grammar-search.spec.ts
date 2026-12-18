import { expect, type Page, test } from '@playwright/test';

// The Grammar map's search and focus view (docs/HANDOFF-grammar-search.md §12): find a term, see
// what uses it and what fills it, ask "Can X be a Y?", walk, and come back to the map as it was.

const node = (p: Page, id: string) =>
  p.locator(`.react-flow__node[data-id="${id}"] button`).first();
const search = (p: Page) => p.getByRole('combobox', { name: 'Search the grammar' });
const crumbs = (p: Page) => p.getByRole('navigation', { name: 'Where you are' });
const answer = (p: Page) => p.locator('[data-answer]');

/** The map, folded, with no camera or open families kept from an earlier test. */
async function freshMap(p: Page) {
  await p.goto('/grammar');
  await p.evaluate(() => sessionStorage.clear());
  await p.reload();
  await expect(node(p, 'fam/umda')).toBeVisible();
}

test('search, ask, walk, Back, and Esc back to the map as it was left', async ({ page: p }) => {
  await freshMap(p);
  // Something to find again on the way back: a family opened on the map.
  await node(p, 'fam/umda').click();
  await expect(node(p, 'role/mubtada')).toBeVisible();

  await test.step('/ then "majoor": مجرور is a close match; Enter shows its links', async () => {
    await p.locator('body').click({ position: { x: 5, y: 5 } });
    await p.keyboard.press('/');
    await expect(search(p)).toBeFocused();
    // An empty field suggests four terms, the first highlighted.
    await expect(p.getByRole('option')).toHaveCount(4);
    await expect(p.getByRole('option', { selected: true })).toContainText('مجرور');
    await p.keyboard.type('majoor');
    await expect(p.getByText('Close matches for “majoor”')).toBeVisible();
    await expect(p.getByRole('option', { name: /^مجرور, object of a preposition/ })).toBeVisible();
    await p.keyboard.press('Enter');
    await expect(p).toHaveURL(/\/grammar\/focus\/role\/majrur$/);
    await expect(
      p.getByRole('heading', { level: 2, name: /مجرور.*object of a preposition/ }),
    ).toBeVisible();
    await expect(p.getByText('Used in 1 construction · filled by 4 kinds of filler')).toBeVisible();
    // USED IN, on the right of the term: جار ومجرور.
    await expect(p.getByText('Used in', { exact: true })).toBeVisible();
    await expect(node(p, 'cx/jar_majrur')).toBeVisible();
    await expect(node(p, 'cx/jar_majrur')).toContainText('جار ومجرور');
    const centre = await node(p, 'role/majrur').boundingBox();
    const jar = await node(p, 'cx/jar_majrur').boundingBox();
    expect(jar?.x).toBeGreaterThan(centre?.x ?? Infinity);
    // The field keeps focus and shows the term as a chip.
    await expect(search(p)).toBeFocused();
    await expect(p.getByRole('button', { name: 'Clear مجرور' })).toBeVisible();
  });

  await test.step('Tab, "jumla", Enter: "No.", and the question is in the address', async () => {
    await p.keyboard.press('Tab');
    await expect(p.getByRole('combobox', { name: 'Can what be a مجرور?' })).toBeFocused();
    await p.keyboard.type('jumla');
    await expect(p.getByRole('option', { selected: true })).toContainText('جملة');
    await p.keyboard.press('Enter');
    await expect(answer(p)).toContainText(/^No\. جملة can't be a مجرور\./);
    await expect(answer(p)).toContainText('مجرور is filled by');
    await expect(p).toHaveURL(/\/grammar\/focus\/role\/majrur\?can=cat\/jumla$/);
  });

  await test.step('a click on a node walks; Back restores the address and the crumbs', async () => {
    await expect(crumbs(p).getByRole('link')).toHaveText(['Map']);
    await node(p, 'cx/jar_majrur').click();
    // A construction and a category are both fillers: the question drops on this walk.
    await expect(p).toHaveURL(/\/grammar\/focus\/cx\/jar_majrur$/);
    await expect(crumbs(p).getByRole('link')).toHaveText(['Map', 'مجرور']);
    await expect(crumbs(p).locator('[aria-current="page"]')).toHaveText('جار ومجرور');
    await expect(answer(p)).toHaveCount(0);
    await p.goBack();
    await expect(p).toHaveURL(/\/grammar\/focus\/role\/majrur\?can=cat\/jumla$/);
    await expect(crumbs(p).getByRole('link')).toHaveText(['Map']);
    await expect(crumbs(p).locator('[aria-current="page"]')).toHaveText('مجرور');
    await expect(answer(p)).toContainText(/^No\./);
  });

  await test.step('Esc twice: the answer drops, then the map comes back as it was left', async () => {
    await p.getByRole('heading', { level: 1, name: 'Grammar map' }).click();
    await p.keyboard.press('Escape');
    await expect(p).toHaveURL(/\/grammar\/focus\/role\/majrur$/);
    await expect(answer(p)).toHaveCount(0);
    await p.keyboard.press('Escape');
    await expect(p).toHaveURL(/\/grammar$/);
    await expect(p.getByRole('heading', { level: 2, name: 'The whole grammar' })).toBeVisible();
    await expect(node(p, 'role/mubtada')).toBeVisible();
    await expect(p.getByRole('button', { name: /^Clear / })).toHaveCount(0);
  });
});

test('an address with a question answers it and lights its path', async ({ page: p }) => {
  await p.goto('/grammar/focus/role/maful_bih?can=cat/jumla');
  await expect(answer(p)).toContainText(/^Yes\. مفعول به takes جملة/);
  await expect(answer(p)).toContainText('Registry note:');
  // The asked term wears the dashed ring; its link is thick; what is off the path dims.
  await expect(node(p, 'cat/jumla')).toHaveAttribute('data-asked', 'true');
  await expect(node(p, 'role/maful_bih')).not.toHaveAttribute('data-dim', /.*/);
  await expect(p.locator('path[data-path]')).toHaveCount(1);
  await expect(node(p, 'cat/ism')).toHaveAttribute('data-dim', 'true');
  // × drops the question, and with it the lit path.
  await p.getByRole('button', { name: 'Clear جملة' }).click();
  await expect(p).toHaveURL(/\/grammar\/focus\/role\/maful_bih$/);
  await expect(p.locator('path[data-path]')).toHaveCount(0);
  await expect(node(p, 'cat/ism')).not.toHaveAttribute('data-dim', /.*/);
});

test('f on a hovered map node opens its focus view', async ({ page: p }) => {
  await freshMap(p);
  await expect(p.locator('[data-graph-canvas]')).toHaveAttribute('data-graph-phase', 'idle');
  // A construction the map shows on screen (hovering one off the canvas would scroll it).
  const id = await p.evaluate(() => {
    const canvas = document.querySelector('[data-graph-canvas]')?.getBoundingClientRect();
    const nodes = [...document.querySelectorAll<HTMLElement>('.react-flow__node[data-id^="cx/"]')];
    const inside = nodes.find((n) => {
      const r = n.getBoundingClientRect();
      return (
        canvas && r.top > canvas.top + 80 && r.bottom < canvas.bottom && r.left > canvas.left + 400
      );
    });
    return inside?.dataset.id ?? '';
  });
  expect(id).toMatch(/^cx\//);
  const box = await node(p, id).boundingBox();
  await p.mouse.move((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2);
  await expect(p.getByRole('tooltip')).toContainText('show its links');
  await p.keyboard.press('f');
  await expect(p).toHaveURL(new RegExp(`/grammar/focus/${id}$`));
  await expect(crumbs(p).locator('[aria-current="page"]')).toBeVisible();
  await expect(p.getByRole('link', { name: 'Open its diagram' })).toBeVisible();
  // Backspace in the empty search field goes back to where the walk started.
  await search(p).focus();
  await p.keyboard.press('Backspace');
  await expect(p).toHaveURL(/\/grammar$/);
});

test('an unknown term says so, with a way back to the map', async ({ page: p }) => {
  await p.goto('/grammar/focus/role/no_such_thing');
  await expect(p.getByRole('heading', { name: 'There is no term at this address' })).toBeVisible();
  await p.getByRole('link', { name: 'Open the map' }).click();
  await expect(p).toHaveURL(/\/grammar$/);
});
