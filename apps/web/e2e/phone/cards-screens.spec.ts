import { expect, type Page, test } from '@playwright/test';
import { chooseEditorAction } from '../editor-more.ts';
import { enableGeneratedText } from '../generated-text.ts';
import { open } from './routes.ts';

/**
 * Screenshots of cards and pages (phase 5) for review and the canvas's "Built" row: the inspector,
 * notes, Contents, How it works and the key list as full-height sheets at 390 × 844, notes with the
 * keyboard up (simulated), the generated text's tabs (the Sarf tab empty) and the toast; the
 * iPad's cards and popovers at 820 × 1180; the side sheets at 844 × 390. Only with
 * SHOTS=<folder>, only in the `phone` project:
 *   SHOTS=/tmp/shots npm run e2e:phone -w @tarkeeb/web -- screens
 */

const tile = (p: Page, t: string) =>
  p
    .getByTestId('diagram-host')
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });

async function shot(p: Page, name: string) {
  await p.waitForTimeout(500); // past every 300 ms entrance
  await p.screenshot({ path: `${process.env.SHOTS}/cards-${name}.png` });
}

async function fromMore(p: Page, row: RegExp) {
  await p.getByRole('button', { name: 'More' }).tap();
  await p.getByRole('dialog', { name: 'More' }).getByRole('button', { name: row }).tap();
}

const close = async (p: Page) => {
  await p
    .locator('[data-sheet]:not([inert])')
    .getByRole('button', { name: /^Close/ })
    .tap();
  await expect(p.locator('[data-sheet]')).toHaveCount(0);
};

function fakeKeyboard() {
  const real = window.visualViewport;
  if (!real) return;
  let kb = 0;
  const fake = new EventTarget();
  for (const k of ['width', 'offsetLeft', 'offsetTop', 'pageLeft', 'pageTop', 'scale'] as const) {
    Object.defineProperty(fake, k, { get: () => real[k] });
  }
  Object.defineProperty(fake, 'height', { get: () => real.height - kb });
  real.addEventListener('resize', () => fake.dispatchEvent(new Event('resize')));
  Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => fake });
  (window as unknown as { __keyboard: (px: number) => void }).__keyboard = (px: number) => {
    kb = px;
    fake.dispatchEvent(new Event('resize'));
  };
}

test('cards screenshots', async ({ page: p }, info) => {
  test.skip(!process.env.SHOTS || info.project.name !== 'phone', 'SHOTS=<folder> to take them');
  test.setTimeout(180_000);
  await p.addInitScript(fakeKeyboard);
  await enableGeneratedText(p);

  // ---- a phone, upright
  await p.setViewportSize({ width: 390, height: 844 });
  await open(p, '/books/spec-examples/1');
  await p.getByRole('button', { name: /^Contents:/ }).tap();
  await shot(p, 'contents-390');
  await close(p);
  await tile(p, 'قَرَأَ').tap();
  await fromMore(p, /^Inspector/);
  await shot(p, 'inspector-390');
  // Its «الصرف» section: the ṣīgha grid at its compact size (docs/HANDOFF-sarf.md §3).
  await p
    .locator('[data-sheet]:not([inert])')
    .getByRole('grid', { name: /^الصيغة/ })
    .scrollIntoViewIfNeeded();
  await shot(p, 'inspector-sarf-390');
  await close(p);
  await fromMore(p, /^Notes/);
  await shot(p, 'notes-390');
  // The keyboard up: the sheet sits on it, the field and Save to vocab bank above it.
  const sheet = p.locator('[data-sheet]:not([inert])');
  await sheet.locator('input:not([type="radio"]):not([type="checkbox"]), textarea').nth(1).tap();
  await p.evaluate(() =>
    (window as unknown as { __keyboard: (px: number) => void }).__keyboard(336),
  );
  await shot(p, 'notes-keyboard-390');
  await p.evaluate(() => (window as unknown as { __keyboard: (px: number) => void }).__keyboard(0));
  await close(p);
  await fromMore(p, /^How it works/);
  await shot(p, 'info-390');
  await close(p);
  await tile(p, 'قَرَأَ').focus();
  await p.keyboard.press('?');
  await shot(p, 'keys-390');
  await close(p);
  // The generated text: I'rab | Tarkib | Sarf side by side; the Sarf tab while it is empty.
  await p.getByRole('tablist', { name: 'Generated text' }).scrollIntoViewIfNeeded();
  await shot(p, 'generated-390');
  await p.getByRole('tab', { name: /Sarf/ }).tap();
  await shot(p, 'generated-sarf-390');
  await p.getByRole('tab', { name: /I'rab/ }).tap();
  // The toast: above the action bar (the clipboard allowed, as a learner's browser does).
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(p, '/preview/blank');
  await fromMore(p, /^Export/);
  await p
    .getByRole('dialog', { name: 'Export' })
    .getByRole('button', { name: /^Copy text/ })
    .tap();
  await shot(p, 'toast-390');

  // ---- an iPad: the cards and popovers stay (wide and coarse)
  await p.setViewportSize({ width: 820, height: 1180 });
  await open(p, '/books/spec-examples/1');
  await tile(p, 'قَرَأَ').tap();
  await chooseEditorAction(p, 'Inspector', 'tap');
  await chooseEditorAction(p, 'Notes', 'tap');
  await p.getByRole('region', { name: /^Notes for/ }).scrollIntoViewIfNeeded();
  await shot(p, 'cards-820');
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.getByRole('button', { name: /^Contents:/ }).tap();
  await shot(p, 'contents-820');
  await p.keyboard.press('Escape');
  await tile(p, 'قَرَأَ').focus();
  await p.keyboard.press('?');
  await shot(p, 'keys-820');

  // ---- on its side: docked beside the rail
  await p.setViewportSize({ width: 844, height: 390 });
  await open(p, '/books/spec-examples/1');
  await tile(p, 'قَرَأَ').tap();
  await fromMore(p, /^Inspector/);
  await shot(p, 'inspector-844');
  await close(p);
  await fromMore(p, /^Notes/);
  await shot(p, 'notes-844');
  await close(p);
  await p.getByRole('button', { name: /^Contents:/ }).tap();
  await shot(p, 'contents-844');
});
