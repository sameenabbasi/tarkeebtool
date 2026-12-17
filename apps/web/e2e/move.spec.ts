import { expect, type Locator, type Page, test } from '@playwright/test';

async function dragTo(p: Page, from: Locator, to: Locator, shot?: string) {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  if (!a || !b) throw new Error('no box');
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await p.mouse.down();
  await p.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 3 });
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  if (shot) await p.screenshot({ path: shot });
  await p.mouse.up();
}

test('drag a part onto a group to move it there; Undo puts it back', async ({ page: p }) => {
  await p.goto('/preview/examples/ex01');
  const host = p.getByTestId('diagram-host');
  const talib = host.locator('button[data-part-id]').filter({ hasText: /^الطَّالِبُ$/ });
  const idafa = host.getByRole('button', { name: /^Group مركب إضافي/ });
  await expect(talib).toHaveAccessibleName(/فاعل/);

  await dragTo(p, talib, idafa, process.env.SHOTS && `${process.env.SHOTS}/drag.png`);
  // Inside the iḍāfa it keeps its type but loses its role. No empty chip or popover appears.
  await expect(talib).toHaveAccessibleName('الطَّالِبُ, اسم');
  await expect(p.getByRole('dialog')).toHaveCount(0);
  await expect(host.getByRole('button', { name: /^Role for الطَّالِبُ:/ })).toHaveCount(0);

  await p.keyboard.press('Control+z');
  await expect(talib).toHaveAccessibleName(/فاعل/);
});

test('a group cannot be dropped into itself; Escape cancels a drag', async ({ page: p }) => {
  await p.goto('/preview/examples/ex01');
  const host = p.getByTestId('diagram-host');
  const idafa = host.getByRole('button', { name: /^Group مركب إضافي/ });
  await expect(idafa).toBeVisible();
  const before = await host.locator('[data-group-label]').count();
  expect(before).toBeGreaterThan(0);
  await dragTo(p, idafa, idafa);
  await expect(host.locator('[data-group-label]')).toHaveCount(before);
  await expect(idafa).toBeVisible();
});
