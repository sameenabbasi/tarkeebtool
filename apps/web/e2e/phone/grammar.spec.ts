import { expect, type Page, test } from '@playwright/test';
import { open } from './routes.ts';

// The Grammar map's Ṣarf view on a phone (docs/HANDOFF-sarf.md §7, §10): the three route tabs in
// one row, a tap opens a focus view or the verb form's sheet, and no details card without hover.

const node = (p: Page, id: string) => p.locator(`.react-flow__node[data-id="${id}"] button`);

for (const width of [360, 320]) {
  test(`the three route tabs share one row at ${width} px, each a finger wide`, async ({
    page: p,
  }) => {
    await p.setViewportSize({ width, height: 740 });
    await open(p, '/grammar/sarf');
    const tabs = p.getByRole('tablist', { name: 'Grammar views' }).getByRole('tab');
    await expect(tabs).toHaveText(['Map', 'Overview', 'الصرفSarf']);
    const boxes = await tabs.evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { top: Math.round(r.top), w: r.width, h: r.height, right: r.right };
      }),
    );
    for (const b of boxes) {
      expect(b.w).toBeGreaterThanOrEqual(44);
      expect(b.h).toBeGreaterThanOrEqual(44);
      expect(b.right).toBeLessThanOrEqual(width);
    }
    expect(new Set(boxes.map((b) => b.top)).size).toBe(1);
  });
}

test('a tap on a verb form opens its sheet, no card; × closes it; a word class opens its links', async ({
  page: p,
}) => {
  await open(p, '/grammar/sarf');
  await node(p, 'bab/a_i').tap();
  const sheet = p.getByRole('dialog', { name: /^Verb form \(ض\)/ });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('ضَرْبٌ');
  await expect(p.getByRole('tooltip')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Close' }).tap();
  await expect(sheet).toHaveCount(0);

  await node(p, 'class/fiil').tap();
  await expect(p).toHaveURL(/\/grammar\/focus\/class\/fiil$/);
  await expect(p.getByRole('tooltip')).toHaveCount(0);
  await expect(p.getByRole('link', { name: 'Back to Sarf' })).toBeVisible();
});
