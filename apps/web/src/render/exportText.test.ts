import { type AnalysisDoc, makeView } from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { examples } from '../app/examples.ts';
import { exportText } from './exportText.ts';

const ex01 = examples.ex01 as AnalysisDoc;

/** ex01 with كِتَابَ recorded as an active participle, with its source verb and bāb. */
function withForms(): AnalysisDoc {
  const d = structuredClone(ex01);
  const n = d.nodes['ex01:n3'];
  if (n?.kind !== 'leaf') throw new Error('no leaf');
  n.wordClass = 'class/ism_fail';
  n.attrs = { ...n.attrs, 'attr/lemma': 'كتب', 'attr/verb_form': 'bab/a_u' };
  return d;
}

describe('exportText', () => {
  it('writes no «الصرف» section while no word records its form', () => {
    const text = exportText(ex01, makeView(ex01));
    expect(text).toContain('الإعراب');
    expect(text).toContain('Tarkib');
    expect(text).not.toContain('الصرف');
  });

  it('writes «الصرف» after Tarkib and before Notes', () => {
    const d = withForms();
    const lines = exportText(d, makeView(d), { 'ex01:n3': { text: 'a note' } }).split('\n');
    const at = (line: string) => lines.indexOf(line);
    expect(at('الصرف')).toBeGreaterThan(at('Tarkib'));
    expect(at('Notes')).toBeGreaterThan(at('الصرف'));
    expect(lines[at('الصرف') + 1]).toBe('كِتَابَ: اسم فاعل من كتب، باب نصر.');
    expect(lines[at('الصرف') + 2]).toBe('');
  });
});
