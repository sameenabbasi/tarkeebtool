import { expect, type Page, test } from '@playwright/test';
import { chooseEditorAction, editorMore } from './editor-more.ts';

// The cursor (labelling flow v2 · A · Vim): one node of the diagram always has focus; vim-style
// motions move it; verbs act on it. ex01: قَرَأَ الطَّالِبُ كِتَابَ النَّحْوِ (an iḍāfa in a clause).
const host = (p: Page) => p.getByTestId('diagram-host');
const tile = (p: Page, t: string) =>
  host(p)
    .locator('button[data-part-id]')
    .filter({ hasText: new RegExp(`^${t}$`) });
const groupLabel = (p: Page, label: RegExp) => host(p).getByRole('button', { name: label });
const live = (p: Page) => p.locator('[role="dialog"]:not([inert])');
const pill = (p: Page) =>
  p.getByRole('status').filter({ hasText: /NORMAL|VISUAL|RELATE|FILL|HINTS/ });

/** A key as an Arabic keyboard layout sends it: the character differs, the physical key not. */
const arabicKey = (p: Page, code: string, key: string) =>
  p.evaluate(
    ([code, key]) => {
      const t = document.activeElement ?? document.body;
      t.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true }));
    },
    [code, key],
  );

test.describe('on ex01', () => {
  test.beforeEach(async ({ page: p }) => {
    await p.goto('/preview/examples/ex01');
    await expect(tile(p, 'قَرَأَ')).toBeVisible();
  });

  test('the diagram is one Tab stop; its node is the cursor', async ({ page: p }) => {
    await expect(host(p).locator('[tabindex="0"]')).toHaveCount(1);
    await tile(p, 'الطَّالِبُ').click();
    await expect(host(p).locator('[tabindex="0"]')).toHaveCount(1);
    await expect(tile(p, 'الطَّالِبُ')).toHaveAttribute('tabindex', '0');
    await expect(tile(p, 'الطَّالِبُ')).toBeFocused();
    await expect(pill(p)).toHaveText('NORMAL');
  });

  test('motions: h l ← → w b j k 0 $', async ({ page: p }) => {
    // k on a group goes to its head child (the مضاف), until it remembers where you came from.
    await groupLabel(p, /^Group مركب إضافي/).focus();
    await p.keyboard.press('k');
    await expect(tile(p, 'كِتَابَ')).toBeFocused();
    await tile(p, 'قَرَأَ').click();
    // RTL: h and ← go to the next word (on the left).
    await p.keyboard.press('h');
    await expect(tile(p, 'الطَّالِبُ')).toBeFocused();
    await p.keyboard.press('ArrowLeft');
    await expect(tile(p, 'كِتَابَ')).toBeFocused();
    await p.keyboard.press('l');
    await expect(tile(p, 'الطَّالِبُ')).toBeFocused();
    await p.keyboard.press('ArrowRight');
    await expect(tile(p, 'قَرَأَ')).toBeFocused();
    await p.keyboard.press('w');
    await expect(tile(p, 'الطَّالِبُ')).toBeFocused();
    await p.keyboard.press('b');
    await expect(tile(p, 'قَرَأَ')).toBeFocused();
    await p.keyboard.press('$');
    await expect(tile(p, 'النَّحْوِ')).toBeFocused();
    // j: down to the parent bracket; k: back up to the child we came from.
    await p.keyboard.press('j');
    await expect(groupLabel(p, /^Group مركب إضافي/)).toBeFocused();
    await p.keyboard.press('ArrowDown');
    await expect(groupLabel(p, /^Group جملة فعلية/)).toBeFocused();
    await p.keyboard.press('k');
    await expect(groupLabel(p, /^Group مركب إضافي/)).toBeFocused();
    await p.keyboard.press('ArrowUp');
    await expect(tile(p, 'النَّحْوِ')).toBeFocused();
    await p.keyboard.press('0');
    await expect(tile(p, 'قَرَأَ')).toBeFocused();
  });

  test('keys follow the physical key, so an Arabic layout works', async ({ page: p }) => {
    await tile(p, 'قَرَأَ').click();
    await arabicKey(p, 'KeyH', 'ا'); // h
    await expect(tile(p, 'الطَّالِبُ')).toBeFocused();
    await arabicKey(p, 'KeyJ', 'ت'); // j
    await expect(groupLabel(p, /^Group جملة فعلية/)).toBeFocused();
  });

  test('f shows a letter on every node; typing it jumps there', async ({ page: p }) => {
    await tile(p, 'قَرَأَ').click();
    await p.keyboard.press('f');
    await expect(pill(p)).toHaveText('HINTS');
    await expect(host(p).locator('[data-hint]')).toHaveCount(6);
    await p.keyboard.press('f'); // the fourth node in reading order: النَّحْوِ
    await expect(tile(p, 'النَّحْوِ')).toBeFocused();
    await expect(host(p).locator('[data-hint]')).toHaveCount(0);
    await p.keyboard.press('f');
    await p.keyboard.press('Escape');
    await expect(host(p).locator('[data-hint]')).toHaveCount(0);
    await expect(tile(p, 'النَّحْوِ')).toBeFocused();
  });

  test('in a wide diagram, only the nodes on screen get a hint', async ({ page: p }) => {
    // The narrowest wide layout: under 640 px the phone's compact diagram fits ex01 whole.
    await p.setViewportSize({ width: 640, height: 1000 });
    await tile(p, 'قَرَأَ').focus();
    await p.keyboard.press('f');
    const hinted = host(p).locator('[data-hint]');
    await expect(hinted.first()).toBeVisible();
    const count = await hinted.count();
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(6);
    // Every hint sits inside the scroller's visible box.
    const inside = await p.evaluate(() => {
      const box = document.querySelector('[data-diagram-scroller]')?.getBoundingClientRect();
      return [...document.querySelectorAll('[data-hint]')].every((h) => {
        const r = h.getBoundingClientRect();
        return !!box && r.right > box.left && r.left < box.right;
      });
    });
    expect(inside).toBe(true);
    await p.keyboard.press('Escape');
  });

  test('no key leaks behind the Info modal; ? opens the key sheet', async ({ page: p }) => {
    await tile(p, 'قَرَأَ').click();
    await chooseEditorAction(p, 'How Tarkeeb works');
    const info = p.getByRole('dialog', { name: 'How Tarkeeb works' });
    await expect(info).toBeVisible();
    await p.keyboard.press('h');
    await p.keyboard.press('x');
    await p.keyboard.press('Escape');
    await expect(info).toHaveCount(0);
    await expect(editorMore(p)).toBeFocused();
    await expect(tile(p, 'قَرَأَ')).toHaveAttribute('aria-label', /فعل/);
    await expect(tile(p, 'الطَّالِبُ')).not.toBeFocused();

    await tile(p, 'قَرَأَ').focus();
    await p.keyboard.press('?');
    const sheet = p.getByRole('dialog', { name: 'Keys' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('Jump: type the letters shown on a node')).toBeVisible();
    await p.screenshot({ path: 'test-results/lf-keys.png' });
    await p.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(tile(p, 'قَرَأَ')).toBeFocused();
  });

  test('x erases at the cursor, u undoes; r and c open the menus on a group', async ({
    page: p,
  }) => {
    await groupLabel(p, /^Group مركب إضافي/).focus();
    await p.keyboard.press('x');
    await expect(groupLabel(p, /^Group مركب إضافي/)).toHaveCount(0);
    // The cursor stays nearby: on the group's head.
    await expect(tile(p, 'كِتَابَ')).toBeFocused();
    await p.keyboard.press('u');
    await expect(groupLabel(p, /^Group مركب إضافي/)).toHaveCount(1);
    await groupLabel(p, /^Group مركب إضافي/).focus();
    await p.keyboard.press('r');
    await expect(live(p).getByRole('combobox')).toBeFocused();
    await expect(live(p)).toHaveAccessibleName(/^Choose the role of the group/);
    await p.keyboard.press('Escape');
    await expect(groupLabel(p, /^Group مركب إضافي/)).toBeFocused();
    await p.keyboard.press('c');
    await expect(live(p)).toHaveAccessibleName(/^Choose the construction of the group/);
    await p.keyboard.press('Escape');
    await p.keyboard.press('-');
    await expect(host(p).getByRole('button', { name: /^Collapsed group/ })).toBeVisible();
  });
});

test('visual mode: v and motions select a range, Space adds across a gap, g groups', async ({
  page: p,
}) => {
  await p.goto('/preview/split');
  await expect(tile(p, 'ذَهَبْ')).toBeVisible();
  await tile(p, 'ذَهَبْ').focus();
  await p.keyboard.press('v');
  await expect(pill(p)).toHaveText('VISUAL(1)');
  await p.keyboard.press('h');
  await expect(pill(p)).toHaveText('VISUAL(2)');
  // Jump past مِنَ and add البَيْتِ alone: a discontinuous selection.
  await p.keyboard.press('Escape');
  await expect(pill(p)).toHaveText('NORMAL');
  await tile(p, 'تُ').focus();
  await p.keyboard.press('Space');
  await p.keyboard.press('w');
  await p.keyboard.press('w');
  await p.keyboard.press('Space');
  await expect(pill(p)).toHaveText('VISUAL(2)');
  await expect(tile(p, 'مِنَ')).toHaveAttribute('aria-pressed', 'false');
  await p.keyboard.press('g');
  const cx = live(p).and(p.getByRole('dialog', { name: /^Choose the construction of the group/ }));
  await expect(cx.getByRole('combobox')).toBeFocused();
  await p.keyboard.type('idafi');
  await p.keyboard.press('Enter');
  await p.keyboard.press('Escape');
  // Drawn dashed over the gap (مِنَ is not in it).
  await expect(groupLabel(p, /^Group مركب إضافي.*, split/)).toBeVisible();
});

test('the split popover keeps Tab inside itself; Esc gives focus back', async ({ page: p }) => {
  await p.goto('/preview/blank');
  await expect(tile(p, 'ذَهَبْتُ')).toBeVisible();
  await p.keyboard.press('n');
  await expect(tile(p, 'ذَهَبْتُ')).toBeFocused();
  await p.keyboard.press('s');
  const split = p.getByRole('dialog', { name: 'Split ذَهَبْتُ into parts' });
  await expect(split).toBeVisible();
  const inside = () => split.evaluate((el) => el.contains(document.activeElement));
  for (let i = 0; i < 5; i++) {
    await p.keyboard.press('Tab');
    expect(await inside()).toBe(true);
  }
  for (let i = 0; i < 5; i++) {
    await p.keyboard.press('Shift+Tab');
    expect(await inside()).toBe(true);
  }
  await p.keyboard.press('Escape');
  await expect(split).toHaveCount(0);
  await expect(host(p).locator('[data-nav]:focus')).toHaveCount(1);
});

test('relate: a marks the source, the cursor finds the target, Enter opens the menu', async ({
  page: p,
}) => {
  await p.goto('/preview/examples/ex01');
  await expect(tile(p, 'قَرَأَ')).toBeVisible();
  await tile(p, 'الطَّالِبُ').focus();
  await p.keyboard.press('a');
  await expect(pill(p)).toContainText('RELATE');
  await expect(pill(p)).toContainText('الطَّالِبُ');
  await p.keyboard.press('l');
  await p.keyboard.press('Enter');
  const rel = live(p).and(p.getByRole('dialog', { name: /^Relation from الطَّالِبُ to قَرَأَ/ }));
  await expect(rel.getByRole('combobox')).toBeFocused();
  await p.keyboard.press('Escape');
  await expect(pill(p)).toHaveText('NORMAL');
});

test.describe('in a book', () => {
  // A learner of its own, so the shared e2e learner's work is never touched.
  test.use({ storageState: { cookies: [], origins: [] } });

  test('completing a sentence makes Next the filled button and moves focus to it', async ({
    page: p,
  }) => {
    const username = `cursor_${Date.now().toString(36)}`;
    const res = await p.request.post('/api/auth/signup', {
      data: { username, password: 'a cursor password' },
    });
    expect(res.status()).toBe(201);
    await p.goto('/books/spec-examples/1');
    await expect(tile(p, 'قَرَأَ')).toBeVisible();
    const next = p.getByRole('link', { name: 'Next sentence' });
    await expect(p.getByText('Complete', { exact: true })).toBeVisible();
    // Erase a part's labels (in progress), then undo: complete again.
    await tile(p, 'قَرَأَ').focus();
    await p.keyboard.press('x');
    await expect(p.getByText('Complete', { exact: true })).toHaveCount(0);
    await p.keyboard.press('u');
    await expect(p.getByText('Complete', { exact: true })).toBeVisible();
    await expect(next).toBeFocused();
    await expect(next).toHaveClass(/primary/);
    await expect(p.locator('[aria-live="polite"]').last()).toContainText('Sentence complete.');
    // ] goes to the next sentence.
    await tile(p, 'قَرَأَ').focus();
    await p.keyboard.press(']');
    await expect(p).toHaveURL(/\/books\/spec-examples\/2$/);
  });
});
