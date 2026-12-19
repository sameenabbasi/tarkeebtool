import * as core from '@tarkeeb/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { optionsFor, replacedNote, sectionsFor, signUse, valueLabel } from './sections.ts';

function attribute(id: string) {
  const a = core.attributeOf(id);
  if (!a) throw new Error(`missing ${id}`);
  return a;
}

afterEach(() => vi.restoreAllMocks());

describe('Inspector values and headings', () => {
  it('reads roots, patterns and lexical groups, preserving unknown recorded ids', () => {
    expect(valueLabel(attribute('attr/root'), ['ك', 'ت', 'ب'])).toBe('ك ت ب');
    const form = attribute('attr/verb_form');
    expect(valueLabel(form, 'bab/a_u')).toBe('نَصَرَ يَنْصُرُ · (ن)');
    expect(valueLabel(form, 'bab/old')).toBe('bab/old');
    const group = attribute('attr/lexgroup');
    expect(valueLabel(group, 'lex/kana')).toBe('الأفعال الناقصة');
    expect(valueLabel(group, 'lex/old')).toBe('lex/old');
    expect(valueLabel(attribute('attr/sarf'), 'other')).toBe('other');
  });

  it('names replacements where available and still explains deprecated facts without one', () => {
    const a = attribute('attr/niyaba');
    expect(replacedNote(a)).toContain('العدد، المنصرف وغير المنصرف');
    expect(replacedNote({ ...a, replacedBy: 'attr/other' })).toBe(
      'No longer asked: now recorded as attr/other.',
    );
    expect(replacedNote({ ...a, replacedBy: undefined })).toBe('No longer asked.');
  });

  it('indents children of selectable values but not headings and never offers headings as values', () => {
    const a = attribute('attr/mani_sarf');
    vi.spyOn(core, 'valuesFor').mockReturnValue([
      { id: 'empty', ar: 'فارغ', heading: true },
      {
        id: 'outer',
        ar: 'عنوان',
        heading: true,
        children: [
          {
            id: 'inner',
            ar: 'فرع',
            heading: true,
            children: [{ id: 'one', ar: 'أ', children: [{ id: 'two', ar: 'ب' }] }],
          },
        ],
      },
    ]);
    expect(optionsFor(a, 'class/ism')).toEqual([
      { group: 'فارغ', options: [] },
      {
        group: 'عنوان',
        options: [
          { value: 'one', label: 'أ' },
          { value: 'two', label: '  ب' },
        ],
      },
    ]);
  });

  it('omits empty bāb groups', () => {
    vi.spyOn(core, 'valuesFor').mockReturnValue([{ id: 'bab/a_u', ar: 'نَصَرَ يَنْصُرُ' }]);
    expect(optionsFor(attribute('attr/verb_form'), 'class/fiil')).toMatchObject([
      { options: [{ value: 'bab/a_u' }] },
    ]);
  });

  it('puts ungrouped stale facts in the first section and tolerates missing definitions', () => {
    const doc = core.newDoc('زيد');
    const part = Object.values(doc.nodes).find((n) => n.kind === 'leaf');
    if (!part) throw new Error('no word');
    part.attrs = { 'attr/implicit_kind': 'mustatir', 'attr/missing': 'old' };
    vi.spyOn(core, 'staleAttrs').mockReturnValue(Object.keys(part.attrs));
    const sections = sectionsFor(core.makeView(doc), part);
    expect(sections[0]?.stale.map((a) => a.id)).toEqual(['attr/implicit_kind']);
    expect(sections.slice(1).flatMap((s) => s.stale)).toEqual([]);
  });

  it('suggests nothing without a state and just the visible sign for a recorded dual', () => {
    const doc = core.newDoc('طالبان');
    const part = Object.values(doc.nodes).find((n) => n.kind === 'leaf');
    if (!part) throw new Error('no word');
    part.wordClass = 'class/ism';
    part.attrs = { 'attr/number': 'muthanna' };
    expect(signUse(core.makeView(doc), part)).toBeUndefined();
    part.attrs['attr/inflection_state'] = 'rafa';
    expect(signUse(core.makeView(doc), part)).toMatchObject({
      sign: 'الألف',
      op: { ops: [{ attr: 'attr/irab_sign', value: 'alif' }] },
    });
  });
});
