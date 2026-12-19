import { expect, type Locator } from '@playwright/test';
import { editorBox } from './editor-layout.ts';

/** Check the actual Amiri glyphs, not the nominal CSS line box. */
export async function expectLabelInkInside(label: Locator) {
  await expect(label).toBeVisible();
  const { text, above, below } = await label.evaluate(async (el) => {
    await document.fonts.ready;
    const ink = document.createElement('canvas').getContext('2d');
    const node = Array.from(el.childNodes).find(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
    );
    if (!ink || !node?.textContent) throw new Error('Expected a plain Arabic diagram label');
    const css = getComputedStyle(el);
    const text = node.textContent;
    const box = el.getBoundingClientRect();
    ink.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    ink.direction = css.direction === 'rtl' ? 'rtl' : 'ltr';
    const { actualBoundingBoxAscent, actualBoundingBoxDescent } = ink.measureText(text);

    // A zero-size inline block gives the line's real alphabetic baseline in the browser.
    const line = document.createElement('span');
    const marker = document.createElement('span');
    marker.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    el.replaceChild(line, node);
    line.append(node, marker);
    const baseline = marker.getBoundingClientRect().bottom;
    line.replaceWith(node);
    return {
      text,
      above: baseline - actualBoundingBoxAscent - box.top - Number.parseFloat(css.borderTopWidth),
      below:
        box.bottom - Number.parseFloat(css.borderBottomWidth) - baseline - actualBoundingBoxDescent,
    };
  });
  // Allow font metric rounding, not a full pixel of ink outside the border.
  expect(above, `${text}: room above the ink`).toBeGreaterThanOrEqual(-0.5);
  expect(below, `${text}: room below the ink`).toBeGreaterThanOrEqual(-0.5);
}

export async function expectSeparatePronounRelations(host: Locator) {
  const link = host.getByRole('button', { name: 'Relation الرابط', exact: true });
  const antecedent = host.getByRole('button', { name: 'Relation مرجع الضمير', exact: true });
  await expectLabelInkInside(link);
  await expectLabelInkInside(antecedent);
  const [a, b] = await Promise.all([editorBox(link), editorBox(antecedent)]);
  expect(Math.min(a.x + a.width, b.x + b.width)).toBeGreaterThan(Math.max(a.x, b.x));
  expect(Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height)).toBeGreaterThanOrEqual(7);
}
