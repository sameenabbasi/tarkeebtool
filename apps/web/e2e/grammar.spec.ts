import { readFile } from 'node:fs/promises';
import { type Download, expect, type Page, test } from '@playwright/test';

// The Grammar map (docs/decisions.md, "Interactive grammar graph"): public, families fold and
// open in place, a construction opens its own view, Back returns, and "Download SVG" gives the
// original drawing of the whole view.

const shot = async (p: Page, name: string) => {
  if (!process.env.SHOTS) return;
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};
const node = (p: Page, id: string) =>
  p.locator(`.react-flow__node[data-id="${id}"] button`).first();
const svgOf = async (d: Download) => readFile((await d.path()) as string, 'utf8');

test.describe('signed out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('the grammar map is public; every other page still asks to sign in', async ({ page: p }) => {
    await p.goto('/grammar');
    await expect(p.getByRole('heading', { level: 1, name: 'Grammar map' })).toBeVisible();
    await expect(node(p, 'cx/jumla_ismiyya')).toBeVisible();
    // Families start folded, each one click away from its roles.
    await expect(node(p, 'fam/umda')).toHaveAttribute('aria-expanded', 'false');
    await shot(p, 'grammar-map');

    await p.goto('/');
    await expect(p.getByRole('form', { name: 'Sign in' })).toBeVisible();
  });
});

test('a family opens in place; a construction opens its own view; Back returns', async ({
  page: p,
}) => {
  await p.goto('/grammar');
  await p.evaluate(() => sessionStorage.clear());
  await p.reload();
  await expect(node(p, 'fam/umda')).toBeVisible();
  await expect(node(p, 'role/mubtada')).toHaveCount(0);

  await node(p, 'fam/umda').click();
  await expect(node(p, 'role/mubtada')).toBeVisible();
  await expect(p.getByRole('button', { name: /Click to hide its roles/ }).first()).toBeVisible();
  await shot(p, 'grammar-family-open');

  await node(p, 'cx/jumla_ismiyya').click();
  await expect(p).toHaveURL(/\/grammar\/cx\/jumla_ismiyya$/);
  await expect(p.getByRole('heading', { level: 2, name: /nominal sentence/ })).toBeVisible();
  await expect(node(p, 'role/mubtada')).toBeVisible();
  await expect(node(p, 'role/khabar')).toBeVisible();
  await expect(p.getByRole('region', { name: /Also allowed here/ })).toBeVisible();
  await shot(p, 'grammar-construction');

  await p.goBack();
  await expect(p).toHaveURL(/\/grammar$/);
  // The map comes back as it was left: the family still open.
  await expect(node(p, 'role/mubtada')).toBeVisible();
});

test('the key shows from the start; the canvas goes full screen and back', async ({ page: p }) => {
  await p.goto('/grammar');
  await expect(p.getByText('a role family, folded (click to open)')).toBeVisible();
  await expect(p.getByRole('button', { name: 'Hide the key' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(node(p, 'fam/umda')).toBeVisible();
  await p.getByRole('button', { name: 'Full screen' }).click();
  await expect.poll(() => p.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect(node(p, 'fam/umda')).toBeVisible();
  await p.getByRole('button', { name: 'Leave full screen' }).click();
  await expect.poll(() => p.evaluate(() => document.fullscreenElement === null)).toBe(true);
  await expect(p.getByRole('button', { name: 'Full screen' })).toBeVisible();
});

test('Download SVG is the whole view, every family drawn, with Amiri inside', async ({
  page: p,
}) => {
  await p.goto('/grammar');
  await p.evaluate(() => sessionStorage.clear());
  await p.reload();
  await expect(node(p, 'fam/umda')).toBeVisible();
  const map = p.waitForEvent('download');
  await p.getByRole('button', { name: 'Download SVG' }).click();
  const mapFile = await map;
  expect(mapFile.suggestedFilename()).toBe('grammar.svg');
  const mapSvg = await svgOf(mapFile);
  expect(mapSvg.startsWith('<svg')).toBe(true);
  expect(mapSvg).toContain('@font-face');
  expect(mapSvg).not.toContain('var(--');
  // Folded on screen, drawn in the file.
  expect(mapSvg).toContain('<title>role/mubtada');
  expect(mapSvg).toMatch(/href="http[^"]*\/grammar\/cx\/jumla_ismiyya"/);

  await p.goto('/grammar/cx/jumla_ismiyya');
  const one = p.waitForEvent('download');
  await p.getByRole('button', { name: 'Download SVG' }).click();
  const oneFile = await one;
  expect(oneFile.suggestedFilename()).toBe('jumla_ismiyya.svg');
  expect(await svgOf(oneFile)).toContain('Also allowed here');
});

test('Sarf: the third tab draws word forms; a class opens its links, a verb form its parts', async ({
  page: p,
}) => {
  await p.goto('/grammar');
  await p.evaluate(() => sessionStorage.clear());
  await p.reload();
  const tabs = p.getByRole('tablist', { name: 'Grammar views' });
  await expect(tabs.getByRole('tab')).toHaveText(['Map', 'Overview', 'الصرفSarf']);
  await tabs.getByRole('tab', { name: /Sarf/ }).click();
  await expect(p).toHaveURL(/\/grammar\/sarf$/);
  await expect(tabs.getByRole('tab', { name: /Sarf/ })).toHaveAttribute('aria-selected', 'true');
  await expect(p.getByRole('heading', { level: 2, name: /Word forms/ })).toBeVisible();
  await expect(node(p, 'bab/a_u')).toContainText('نَصَرَ يَنْصُرُ');
  await expect(node(p, 'decl/muthanna:rafa')).toContainText('الألف');
  await expect(p.getByText('attached to: takes that class’s signs')).toBeVisible();
  await shot(p, 'grammar-sarf');

  // A verb form opens its principal parts beside the canvas; Esc closes them, focus goes back.
  await node(p, 'bab/a_u').click();
  const panel = p.getByRole('complementary', { name: 'نَصَرَ يَنْصُرُ' });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Verb form (ن)');
  await expect(panel).toContainText('نَصْرٌ');
  await expect(node(p, 'bab/a_u')).toHaveAttribute('aria-expanded', 'true');
  await shot(p, 'grammar-sarf-bab');
  await p.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(node(p, 'bab/a_u')).toHaveAttribute('aria-expanded', 'false');

  // A word class opens its links; the walk comes back to Sarf.
  await node(p, 'class/ism_fail').click();
  await expect(p).toHaveURL(/\/grammar\/focus\/class\/ism_fail$/);
  await expect(
    p.getByRole('navigation', { name: 'Where you are' }).getByRole('link', { name: 'Sarf' }),
  ).toBeVisible();
  await p.getByRole('link', { name: 'Back to Sarf' }).click();
  await expect(p).toHaveURL(/\/grammar\/sarf$/);
  await expect(p.getByRole('heading', { level: 2, name: /Word forms/ })).toBeVisible();
  await expect(node(p, 'bab/a_u')).toBeVisible();

  // Download SVG: the same drawing as npm run graph -- --only sarf, linking back to the page.
  const file = p.waitForEvent('download');
  await p.getByRole('button', { name: 'Download SVG' }).click();
  const svg = await file;
  expect(svg.suggestedFilename()).toBe('sarf.svg');
  const text = await svgOf(svg);
  expect(text).toContain('<title>bab/a_u');
  expect(text).toContain('@font-face');
  expect(text).toMatch(/href="http[^"]*\/grammar\/focus\/class\/ism_fail"/);
});

test('a learner’s own terms join the graph', async ({ page: p }) => {
  const term = {
    id: 'user/role/e2e_grammar',
    kind: 'role',
    ar: 'دور تجريبي',
    en: 'e2e grammar role',
    family: 'fam/umda',
    case: 'rafa',
    parents: ['cx/jumla_ismiyya'],
  };
  expect((await p.request.put('/api/terms', { data: term })).ok()).toBe(true);
  try {
    await p.goto('/grammar/cx/jumla_ismiyya');
    await expect(node(p, 'user/role/e2e_grammar')).toBeVisible();
    await expect(node(p, 'user/role/e2e_grammar')).toContainText('e2e grammar role');
  } finally {
    await p.request.delete('/api/terms/role/e2e_grammar');
  }
});

test('an address with no construction says so', async ({ page: p }) => {
  await p.goto('/grammar/cx/no_such_thing');
  await expect(
    p.getByRole('heading', { name: 'There is no construction at this address' }),
  ).toBeVisible();
  await p.getByRole('link', { name: 'Open the map' }).click();
  await expect(p).toHaveURL(/\/grammar$/);
});
