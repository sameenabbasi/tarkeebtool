import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';

const html = (p: Page) => p.locator('html');
const choose = async (p: Page, name: string) => {
  await p.getByRole('button', { name: 'Settings', exact: true }).click();
  await p.getByRole('group', { name: 'Theme' }).getByRole('button', { name }).click();
  await p.keyboard.press('Escape');
};

test('the page is light until dark is chosen, then stays dark on every page', async ({
  page: p,
}) => {
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.goto('/preview/examples/ex01');
  await expect(html(p)).toHaveAttribute('data-theme', 'light');
  await choose(p, 'Dark');
  await expect(html(p)).toHaveAttribute('data-theme', 'dark');
  for (const path of ['/', '/vocab/isms', '/terms', '/whats-new', '/grammar']) {
    await p.goto(path);
    await expect(p.locator('body')).toHaveCSS('background-color', 'rgb(18, 19, 20)');
    await expect(p.getByRole('banner')).toHaveCSS('background-color', 'rgb(34, 36, 39)');
  }
});

test('Match device follows the device as it changes', async ({ page: p }) => {
  await p.emulateMedia({ colorScheme: 'light' });
  await p.goto('/preview/examples/ex01');
  await choose(p, 'Match device');
  await expect(html(p)).toHaveAttribute('data-theme', 'light');
  await p.emulateMedia({ colorScheme: 'dark' });
  await expect(html(p)).toHaveAttribute('data-theme', 'dark');
});

test('a diagram exported in the dark theme keeps the light colours', async ({ page: p }) => {
  await p.goto('/preview/examples/ex01');
  await choose(p, 'Dark');
  await p.getByRole('button', { name: 'Export' }).click();
  const download = p.waitForEvent('download');
  await p.getByRole('menuitem', { name: /Diagram/ }).click();
  const svg = await readFile((await (await download).path()) as string, 'utf8');
  expect(svg).toContain('fill="#fff9eb"');
  expect(svg).not.toContain('#222427');
});
