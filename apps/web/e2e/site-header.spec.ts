import { expect, test } from '@playwright/test';
import { editorBox, expectNoPageOverflow, expectOutlinedControl } from './editor-layout.ts';

const editorPath = '/books/spec-examples/1';

test.use({ reducedMotion: 'reduce' });

test('all wide headers share one paper row aligned to the screen edges', async ({ page }) => {
  const banner = page.getByRole('banner');
  const back = banner.getByRole('link', { name: /^Back to/ });
  const editorStart = banner.getByLabel('Previous sentence', { exact: true });
  const editorEnd = banner.getByRole('button', { name: 'Settings', exact: true });
  const routes = [
    {
      path: '/',
      start: banner.getByText('تركيب', { exact: true }),
      end: banner.getByRole('button', { name: 'Account' }),
    },
    {
      path: '/vocab/isms',
      start: back,
      end: banner.getByRole('button', { name: 'Export vocab bank' }),
    },
    {
      path: '/terms',
      start: back,
      end: banner.getByRole('searchbox', { name: 'Search your terms' }),
    },
    { path: '/grammar', start: back, end: banner.getByRole('tab', { name: /Sarf/ }) },
    { path: '/whats-new', start: back },
  ];

  for (const width of [1920, 640]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(editorPath);
    await expect(editorEnd).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(banner).toHaveCSS('background-color', 'rgb(255, 249, 235)');
    const [bar, start, end] = await Promise.all([
      editorBox(banner),
      editorBox(editorStart),
      editorBox(editorEnd),
    ]);
    const bottomRule = await banner.evaluate((el) => getComputedStyle(el).borderBottom);
    const viewport = await page.evaluate(() => document.documentElement.clientWidth);
    expect(bar.x).toBe(0);
    expect(bar.width).toBeCloseTo(viewport);
    expect(start.x).toBeCloseTo(16);
    expect(viewport - end.x - end.width).toBeCloseTo(16);

    if (width === 1920) {
      const card = await editorBox(page.getByRole('region', { name: 'Sentence analysis' }));
      expect(card.width).toBeLessThan(bar.width);
      expect(card.x + card.width / 2).toBeCloseTo(bar.x + bar.width / 2);
    }

    for (const route of routes) {
      await test.step(`${width}px: ${route.path}`, async () => {
        await page.goto(route.path);
        await expect(route.start).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await expect(banner).toHaveCSS('background-color', 'rgb(255, 249, 235)');
        expect(await banner.evaluate((el) => getComputedStyle(el).borderBottom)).toBe(bottomRule);
        const frame = await editorBox(banner);
        expect(frame.height).toBeCloseTo(bar.height);
        expect(frame.width).toBeCloseTo(bar.width);
        expect((await editorBox(route.start)).x).toBeCloseTo(start.x);
        if (route.end) {
          const last = await editorBox(route.end);
          expect(last.x + last.width).toBeCloseTo(end.x + end.width);
          expect(last.y + last.height / 2).toBeCloseTo(end.y + end.height / 2);
        }
        if (route.start === back) await expectOutlinedControl(back);
        await expectNoPageOverflow(page);
      });
    }
  }
});

test('menus anchored near either screen edge open fully in view', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 800 });
  const banner = page.getByRole('banner');
  for (const [path, trigger, name] of [
    [editorPath, /^Contents:/, 'Contents'],
    [editorPath, 'Settings', 'Settings'],
    ['/', 'Account', 'Account'],
  ] as const) {
    await page.goto(path);
    const button = banner.getByRole('button', { name: trigger, exact: true });
    await button.click();
    const dialog = page.getByRole('dialog', { name, exact: true });
    await expect(dialog).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(button).toBeFocused();
  }
});

test('keyboard search in both headers keeps a real focus outline in forced colours', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  const banner = page.getByRole('banner');
  const search = banner.getByRole('searchbox');
  for (const path of ['/vocab/isms', '/terms']) {
    await page.goto(path);
    await expect(search).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(banner.getByRole('link', { name: /^Back to/ })).toBeFocused();
    await page.keyboard.press('/');
    await expect(search).toBeFocused();
    await expect(search).toHaveCSS('outline-style', 'solid');
    await expect(search).toHaveCSS('outline-offset', '2px');
  }
});

test('Grammar tabs preserve Back to the Library or the remembered sentence', async ({ page }) => {
  await page.goto(editorPath);
  await expect(page.getByRole('button', { name: /^Contents:/ })).toBeVisible();
  const banner = page.getByRole('banner');
  await banner.getByRole('link', { name: 'Library', exact: true }).click();
  await banner.getByRole('link', { name: 'Grammar map' }).click();
  await banner.getByRole('tab', { name: 'Overview' }).click();
  await expect(page).toHaveURL(/\/grammar\/overview$/);
  await banner.getByRole('link', { name: 'Back to the library' }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/grammar');
  await banner.getByRole('tab', { name: /Sarf/ }).click();
  await expect(page).toHaveURL(/\/grammar\/sarf$/);
  const back = banner.getByRole('link', { name: /^Back to sentence/ });
  await expect(back).toHaveAttribute('href', editorPath);
  await back.click();
  await expect(page).toHaveURL(new RegExp(`${editorPath}$`));
});
