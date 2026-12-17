import { expect, type Page, test } from '@playwright/test';
import { open } from './routes.ts';

/**
 * Screenshots of labelling by touch (phase 4) for review and the canvas's "Built" row: the sheet
 * in its main states at 390 × 844 (frames B–G, K), the popovers by touch at 820 × 1180 (an iPad:
 * no key chips) and the side sheet at 844 × 390 (frame M). Only with SHOTS=<folder>, only in the
 * `phone` project:
 *   SHOTS=/tmp/shots npm run e2e:phone -w @tarkeeb/web -- screens
 */

const host = (p: Page) => p.getByTestId('diagram-host');
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
const menu = (p: Page, name: RegExp) =>
  p.locator('[role="dialog"]:not([inert])').and(p.getByRole('dialog', { name }));
const TYPE = { اسم: 'اسم noun', فعل: 'فعل verb', حرف: 'حرف particle' } as const;

async function shot(p: Page, name: string) {
  await p.waitForTimeout(500); // past every 300 ms move and the advance
  await p.screenshot({ path: `${process.env.SHOTS}/sheet-${name}.png` });
}

/** The first tap opens the label menu. Ask both takes it to the type step (frame B). */
async function start(p: Page, word: string, width: number) {
  await tile(p, word).tap();
  const labelStep = menu(p, new RegExp(`^Choose the label of ${word}$`));
  await expect(labelStep).toBeVisible();
  await shot(p, `label-${width}`);
  await labelStep.getByRole('switch', { name: 'Ask both' }).tap();
  await expect(menu(p, new RegExp(`^Choose the type of ${word}$`))).toBeVisible();
  await shot(p, `type-${width}`);
}

async function label(p: Page, word: string, t: keyof typeof TYPE, role: string) {
  await menu(p, new RegExp(`^Choose the type of ${word}$`))
    .getByRole('button', { name: TYPE[t], exact: true })
    .tap();
  await menu(p, new RegExp(`^Choose the role of ${word}$`))
    .getByRole('option', { name: role, exact: true })
    .tap();
}

test('sheet screenshots', async ({ page: p }, info) => {
  test.skip(!process.env.SHOTS || info.project.name !== 'phone', 'SHOTS=<folder> to take them');
  test.setTimeout(180_000);

  // ---- a phone, upright
  await p.setViewportSize({ width: 390, height: 844 });
  await open(p, '/preview/blank');
  await start(p, 'ذَهَبْتُ', 390);
  await menu(p, /^Choose the type of ذَهَبْتُ$/)
    .getByRole('button', { name: 'Split the word into parts' })
    .tap();
  await expect(menu(p, /^Split ذَهَبْتُ into parts$/)).toBeVisible();
  await shot(p, 'split-390');
  await menu(p, /^Split ذَهَبْتُ into parts$/)
    .getByRole('button', { name: 'Make part' })
    .tap();
  await label(p, 'ذَهَبْ', 'فعل', 'فعل');
  await menu(p, /^Choose the type of تُ$/)
    .getByRole('button', { name: TYPE.اسم, exact: true })
    .tap();
  await expect(menu(p, /^Choose the role of تُ$/)).toBeVisible();
  await shot(p, 'role-390');
  const field = menu(p, /^Choose the role of تُ$/).getByRole('combobox');
  await field.tap();
  await field.fill('fa');
  await shot(p, 'search-390');
  await menu(p, /^Choose the role of تُ$/)
    .getByRole('option', { name: 'فاعل', exact: true })
    .tap();
  await expect(menu(p, /^Choose the type of مِنَ$/)).toBeVisible();
  await shot(p, 'advance-390');
  await label(p, 'مِنَ', 'حرف', 'حرف جر');
  await label(p, 'البَيْتِ', 'اسم', 'مجرور');
  await label(p, 'إِلَى', 'حرف', 'حرف جر');
  await label(p, 'المَسْجِدِ', 'اسم', 'مجرور');
  await expect(p.locator('[data-sheet]')).toHaveCount(0);
  await shot(p, 'labelled-390');

  // Press and hold مِنَ, let go: picking (frame F); a tap adds البَيْتِ.
  const b = await tile(p, 'مِنَ').boundingBox();
  if (!b) throw new Error('no box');
  const at = {
    pointerType: 'touch',
    pointerId: 3,
    isPrimary: true,
    button: 0,
    clientX: b.x + b.width / 2,
    clientY: b.y + b.height / 2,
  };
  await tile(p, 'مِنَ').dispatchEvent('pointerdown', at);
  await p.waitForTimeout(600);
  await shot(p, 'lifted-390');
  await tile(p, 'مِنَ').dispatchEvent('pointerup', at);
  await tile(p, 'البَيْتِ').tap();
  await shot(p, 'picking-390');
  await p
    .getByRole('toolbar', { name: 'Picking words' })
    .getByRole('button', { name: 'Group them' })
    .tap();
  await expect(menu(p, /^Choose the construction of the group/)).toBeVisible();
  await shot(p, 'construction-390');
  await menu(p, /^Choose the construction of the group/)
    .getByRole('option', { name: 'جار ومجرور' })
    .tap();
  await expect(menu(p, /^Choose the role of the group/)).toBeVisible();
  await shot(p, 'group-role-390');
  await menu(p, /^Choose the role of the group/)
    .getByRole('option', { name: 'متعلِّق', exact: true })
    .tap();
  await expect(p.locator('[data-sheet]')).toHaveCount(0);
  await shot(p, 'waits-390');

  // ⋯ as a modal sheet (frame K).
  await p.getByRole('button', { name: 'More' }).tap();
  await expect(p.getByRole('dialog', { name: 'More' })).toBeVisible();
  await shot(p, 'more-390');
  await p.getByRole('dialog', { name: 'More' }).getByRole('button', { name: 'Close' }).tap();

  // ---- an iPad: the wide layout's popovers, by touch (no key chips)
  await p.setViewportSize({ width: 820, height: 1180 });
  await open(p, '/preview/split');
  await start(p, 'ذَهَبْ', 820);
  await menu(p, /^Choose the type of ذَهَبْ$/)
    .getByRole('button', { name: TYPE.فعل, exact: true })
    .tap();
  await shot(p, 'role-820');

  // ---- on its side: the side sheet beside the rail (frame M)
  await p.setViewportSize({ width: 844, height: 390 });
  await open(p, '/preview/split');
  await start(p, 'ذَهَبْ', 844);
  await menu(p, /^Choose the type of ذَهَبْ$/)
    .getByRole('button', { name: TYPE.فعل, exact: true })
    .tap();
  await shot(p, 'role-844');
  await menu(p, /^Choose the role of ذَهَبْ$/)
    .getByRole('option', { name: 'فعل', exact: true })
    .tap();
  await expect(menu(p, /^Choose the type of تُ$/)).toBeVisible();
  await shot(p, 'advance-844');
});
