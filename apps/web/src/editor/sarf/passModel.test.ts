import * as core from '@tarkeeb/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CLASS_ROW,
  clearOp,
  pickOp,
  recorded,
  rowModels,
  rowName,
  visibleChips,
} from './passModel.ts';
import { attrOp } from './sections.ts';

const doc = core.newDoc('يكتب');
const part = Object.values(doc.nodes).find((n) => n.kind === 'leaf');
if (!part) throw new Error('no word');
const id = part.id;
const verb = core.makeView(core.applyOp(doc, core.setClassOp(id, 'class/fiil')).doc);

function apply(view: core.View, op: core.Op | null) {
  if (!op) throw new Error('no operation');
  return core.makeView(core.applyOp(view.doc, op).doc);
}

afterEach(() => vi.restoreAllMocks());

describe('the recorded pass row', () => {
  it('does not offer a row, value or edit for a word no longer in the document', () => {
    expect(rowModels(verb, 'gone')).toEqual([]);
    expect(rowName(verb, id, null)).toBe('');
    expect(rowName(verb, id, 'attr/ending')).toBe('');
    expect(recorded(verb, 'gone', CLASS_ROW)).toBeUndefined();
    expect(pickOp(verb, 'gone', CLASS_ROW, 'class/fiil_madi')).toBeNull();
    expect(clearOp(verb, 'gone', CLASS_ROW)).toBeNull();
    expect(clearOp(verb, id, CLASS_ROW)).toBeNull();
    expect(pickOp(verb, id, 'attr/sigha', '15')).toBeNull();
  });

  it('displays the chosen cell and clears both it and its pronoun together', () => {
    const picked = apply(verb, pickOp(verb, id, 'attr/sigha', '3'));
    expect(rowModels(picked, id)).toContainEqual(
      expect.objectContaining({ kind: 'sigha', value: 3 }),
    );
    expect(core.sighaPronoun(picked, id)?.text).toBe('هُمْ');
    const cleared = apply(picked, clearOp(picked, id, 'attr/sigha'));
    expect(recorded(cleared, id, 'attr/sigha')).toBeUndefined();
    expect(core.sighaPronoun(cleared, id)).toBeUndefined();
  });

  it('shows the twelve diptote causes under three non-selectable headings', () => {
    const noun = apply(verb, core.setClassOp(id, 'class/ism'));
    const diptote = apply(noun, attrOp(id, 'attr/sarf', 'mamnu'));
    const cause = rowModels(diptote, id).find((r) => r.key === 'attr/mani_sarf');
    if (cause?.kind !== 'chips') throw new Error('no causes');
    expect(cause.groups.map((g) => g.head?.en)).toEqual([
      'one cause that counts as two',
      'a name, with',
      'a description, with',
    ]);
    const values = visibleChips(cause, false).map((c) => c.value);
    expect(values).toHaveLength(12);
    expect(values).toContain('alif_tanith_maqsura');
    expect(values).not.toContain('illa_wahida');
  });
});

// The registry can supply rows not in the card's name table, optional translations and
// headings, and fewer classes or verb patterns than the full course.
describe('pass rows from a partial registry', () => {
  it('uses the class label and the attribute id when no English caption is available', () => {
    vi.spyOn(core, 'passRows').mockReturnValue([
      { kind: 'class', root: { id: 'class/other', ar: 'صنف' }, options: [] },
      {
        kind: 'attr',
        attr: { id: 'attr/other', ar: 'نوع', on: 'leaf' },
        values: [
          { id: 'head', ar: 'عنوان', heading: true },
          { id: 'plain', ar: 'خيار' },
        ],
      },
      {
        kind: 'attr',
        attr: { id: 'attr/extra', ar: 'زيادة', en: 'Extra', on: 'leaf' },
        values: [],
      },
    ]);
    const [kind, other, extra] = rowModels(verb, id);
    expect(kind).toMatchObject({ name: 'صنف', ar: 'صنف' });
    expect(other).toMatchObject({
      name: 'attr/other',
      groups: [
        { id: 'head', head: { ar: 'عنوان' }, chips: [] },
        { id: 'plain', chips: [{ value: 'plain', ar: 'خيار' }] },
      ],
    });
    expect(extra?.name).toBe('Extra');
  });

  it('omits empty noun kinds and Other kinds, keeping available classes without a heading', () => {
    vi.spyOn(core, 'passRows').mockReturnValue([
      {
        kind: 'class',
        root: { id: 'class/ism', ar: 'اسم' },
        options: [{ id: 'class/masdar', ar: 'مصدر' }],
      },
    ]);
    vi.spyOn(core, 'attributeOf').mockReturnValue(undefined);
    const [kind] = rowModels(verb, id);
    if (kind?.kind !== 'chips') throw new Error('no kind row');
    expect(kind.more).toBeUndefined();
    expect(kind.groups).toEqual([{ id: 'masdar', chips: [{ value: 'class/masdar', ar: 'مصدر' }] }]);
  });

  it('omits verb form headings with no patterns', () => {
    vi.spyOn(core, 'valuesFor').mockReturnValue([{ id: 'bab/a_u', ar: 'نَصَرَ يَنْصُرُ' }]);
    const form = rowModels(verb, id).find((r) => r.key === 'attr/verb_form');
    expect(form).toMatchObject({ groups: [{ id: 'mujarrad', chips: [{ value: 'bab/a_u' }] }] });
  });
});
