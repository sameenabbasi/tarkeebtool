import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { enableGeneratedText } from './generated-text.ts';

test('Export offers the diagram as SVG and the generated text', async ({ page: p }) => {
  await p.goto('/preview/examples/ex01');
  await expect(p.getByTestId('diagram-host')).toBeVisible();
  await expect(p.getByRole('region', { name: 'Generated text' })).toHaveCount(0);
  await p.getByRole('button', { name: 'Export' }).click();
  const menu = p.getByRole('menu', { name: 'Export' });
  await expect(menu.getByRole('menuitem')).toHaveCount(5);
  if (process.env.SHOTS) {
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${process.env.SHOTS}/export-menu.png` });
  }

  const svgDownload = p.waitForEvent('download');
  await menu.getByRole('menuitem', { name: /Diagram, light/ }).click();
  const svgFile = await svgDownload;
  expect(svgFile.suggestedFilename()).toMatch(/\.svg$/);
  const svg = await readFile((await svgFile.path()) as string, 'utf8');
  expect(svg).toContain('<svg');
  expect(svg).toContain('@font-face');
  expect(svg).not.toContain('var(--');
  expect(svg).toContain('rx="4" fill="#eef0ef" stroke="#73787b"'); // word type
  expect(svg).toContain('rx="4" fill="#fff9eb" stroke="#73787b"'); // construction
  expect(svg).toContain('fill="#fadcd5" stroke="#c2584b"'); // accusative role
  if (process.env.SHOTS) {
    await p.setContent(svg.replace(/^<svg/, '<svg id="x"'));
    await p.locator('#x').screenshot({ path: `${process.env.SHOTS}/export.png` });
    await p.goto('/preview/examples/ex01');
  }

  await p.getByRole('button', { name: 'Export' }).click();
  const textDownload = p.waitForEvent('download');
  await p.getByRole('menuitem', { name: /Generated text/ }).click();
  const text = await readFile((await (await textDownload).path()) as string, 'utf8');
  expect(text).toContain('الإعراب');
  // ex01 records no word's form: no «الصرف» section (docs/HANDOFF-sarf.md §6).
  expect(text).not.toContain('الصرف');
});

test('A word that records its form has a «الصرف» line, in its tab and in the export', async ({
  page: p,
}) => {
  // A learner of their own: the analysis saved here is no other spec's.
  const username = `sarf_${Date.now().toString(36)}`;
  const signup = await p.request.post('/api/auth/signup', {
    data: { username, password: 'a sarf password' },
  });
  expect(signup.status()).toBe(201);
  const { sentence } = await (await p.request.get('/api/books/spec-examples/sentences/1')).json();
  const { doc } = await (await p.request.get(`/api/analyses/${sentence.id}`)).json();
  expect(doc, 'the sentence starts from ex01').toBeTruthy();
  // كِتَابَ recorded as an active participle, with its source verb, bāb and wazn.
  const text = doc.source.text as string;
  const leaf = Object.values(
    doc.nodes as Record<string, { kind: string; segmentId?: string; [k: string]: unknown }>,
  ).find((n) => {
    const seg = n.kind === 'leaf' ? doc.segments[n.segmentId as string] : undefined;
    return seg && text.slice(seg.span.start, seg.span.end) === 'كِتَابَ';
  });
  expect(leaf).toBeTruthy();
  Object.assign(leaf as object, {
    wordClass: 'class/ism_fail',
    attrs: {
      ...((leaf as { attrs?: object }).attrs ?? {}),
      'attr/lemma': 'كتب',
      'attr/verb_form': 'bab/a_u',
      'attr/wazn': 'فعال',
    },
  });
  expect((await p.request.put(`/api/analyses/${sentence.id}`, { data: doc })).ok()).toBe(true);

  await enableGeneratedText(p);
  await p.goto('/books/spec-examples/1');
  const line = 'كِتَابَ: اسم فاعل من كتب، باب نصر، وزنه فعال.';
  await p.getByRole('tab', { name: /Sarf/ }).click();
  const forms = p.getByRole('list', { name: 'Sarf, word by word' });
  await expect(forms.locator('li')).toHaveText([line]);
  if (process.env.SHOTS) {
    await p.getByRole('tablist', { name: 'Generated text' }).scrollIntoViewIfNeeded();
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${process.env.SHOTS}/generated-sarf.png` });
  }

  await p.getByRole('button', { name: 'Export' }).click();
  const textDownload = p.waitForEvent('download');
  await p.getByRole('menuitem', { name: /Generated text/ }).click();
  const lines = (await readFile((await (await textDownload).path()) as string, 'utf8')).split('\n');
  // After Tarkib (and before any notes): the heading, its lines, a blank line.
  expect(lines.indexOf('الصرف')).toBeGreaterThan(lines.indexOf('Tarkib'));
  expect(lines.slice(lines.indexOf('الصرف'), lines.indexOf('الصرف') + 3)).toEqual([
    'الصرف',
    line,
    '',
  ]);
});
