import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { SETTING_KEYS } from '../src/app/settingsStorage.ts';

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

test('a diagram exports in light or dark, whatever the theme on screen', async ({ page: p }) => {
  await p.goto('/preview/examples/ex01');
  const save = async (name: string) => {
    await p.getByRole('button', { name: 'Export' }).click();
    const download = p.waitForEvent('download');
    await p.getByRole('menuitem', { name }).click();
    return readFile((await (await download).path()) as string, 'utf8');
  };
  for (const screen of ['Light', 'Dark']) {
    await choose(p, screen);
    const light = await save('Diagram, light');
    expect(light).toContain('fill="#fff9eb"');
    expect(light).not.toContain('#222427');
    const dark = await save('Diagram, dark');
    expect(dark).toContain('fill="#222427"');
    expect(dark).not.toContain('#fff9eb');
  }
});

test('the page reads the stored theme before the app loads', async ({ page: p }) => {
  const html = await (await p.request.get('/')).text();
  expect(html).toContain(`localStorage.getItem('${SETTING_KEYS.theme}')`);
});
