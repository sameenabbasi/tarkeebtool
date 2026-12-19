import { expect, type Locator, type Page } from '@playwright/test';

export const editorButton = (scope: Locator, name: string) =>
  scope.getByRole('button', { name, exact: true });

export async function editorBox(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error(`No layout box for ${target}`);
  return box;
}

export async function expectNoPageOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    'the whole page should not pan sideways',
  ).toBeLessThanOrEqual(1);
}

export async function expectWordHeader(menu: Locator, word: string, context: string) {
  const title = menu.getByRole('heading', { level: 2 });
  await expect(title).toHaveAttribute('dir', 'rtl');
  const surface = title.getByText(word, { exact: true });
  const caption = title.getByText(context, { exact: true });
  const close = editorButton(menu, 'Close');
  await expect(surface).toBeInViewport({ ratio: 1 });
  await expect(caption).toBeInViewport({ ratio: 1 });
  const [w, c, x] = await Promise.all([editorBox(surface), editorBox(caption), editorBox(close)]);
  expect(c.x + c.width).toBeLessThan(w.x);
  expect(w.x + w.width).toBeLessThan(x.x);
  expect(w.y + w.height).toBeGreaterThan(c.y);
  expect(c.y + c.height).toBeGreaterThan(w.y);
  const fontSize = (item: Locator) =>
    item.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(await fontSize(surface)).toBeGreaterThanOrEqual((await fontSize(caption)) * 1.5);
}

export async function expectOutlinedControl(control: Locator) {
  await expect(control).toBeInViewport({ ratio: 1 });
  const metrics = await control.evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    const css = getComputedStyle(el);
    const luminance = (rgb: string) =>
      (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).reduce((sum, code, i) => {
        const c = Number(code) / 255;
        return (
          sum +
          ([0.2126, 0.7152, 0.0722][i] ?? 0) *
            (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
        );
      }, 0);
    const a = luminance(css.borderTopColor);
    const b = luminance(css.backgroundColor);
    return {
      width,
      height,
      outlined:
        css.borderTopStyle === 'solid' &&
        Number.parseFloat(css.borderTopWidth) > 0 &&
        !css.borderTopColor.startsWith('rgba('),
      contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      hittable: el.contains(document.elementFromPoint(x + width / 2, y + height / 2)),
    };
  });
  expect(metrics).toMatchObject({ outlined: true, hittable: true });
  expect(metrics.width).toBeGreaterThanOrEqual(44);
  expect(metrics.height).toBeGreaterThanOrEqual(44);
  expect(metrics.contrast).toBeGreaterThanOrEqual(3);
}
