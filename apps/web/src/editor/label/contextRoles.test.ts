import { applyOp, makeView, newDoc, partsInOrder, setClassOp, setRoleOp } from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { contextRoles, isInna, isKana } from './contextRoles.ts';

describe('isKana / isInna', () => {
  it('knows كان and its sisters in their common forms', () => {
    for (const w of ['كَانَ', 'وَكَانُوْا', 'يَكُونُ', 'كُنْتُمْ', 'أَصْبَحَ', 'لَيْسَ', 'لَسْتُ', 'مَا زَالَ'])
      expect(isKana(w.replace(' ', '')), w).toBe(true);
    for (const w of ['كَسَرَ', 'ظَلَمَ', 'كِتَاب', 'لَسَ']) expect(isKana(w), w).toBe(false);
  });

  it('tells إنّ (with shadda) from إنْ, and knows the sisters', () => {
    for (const w of ['إِنَّ', 'أَنَّ', 'إِنَّهُ', 'لَكِنَّ', 'كَأَنَّ', 'لَيْتَ', 'لَعَلَّ'])
      expect(isInna(w), w).toBe(true);
    for (const w of ['إِنْ', 'أَنْ', 'إِلَى']) expect(isInna(w), w).toBe(false);
  });
});

describe('contextRoles', () => {
  /** A sentence with its parts typed (ism / fiil / harf per word). */
  function typed(text: string, classes: string[]) {
    let doc = newDoc(text);
    partsInOrder(makeView(doc)).forEach((p, i) => {
      const cls = classes[i];
      if (cls) doc = applyOp(doc, setClassOp(p.id, cls)).doc;
    });
    return { view: makeView(doc), parts: partsInOrder(makeView(doc)) };
  }

  it('offers فعل ناقص on كان, then اسم كان and خبر كان on what follows', () => {
    const { view, parts } = typed('كَانَ الجَوَابُ عَظِيمًا', ['class/fiil', 'class/ism', 'class/ism']);
    const [kana, ism, khabar] = parts as [never, never, never];
    expect(contextRoles(view, kana)).toEqual(['role/fiil_naqis']);
    expect(contextRoles(view, ism)).toEqual(['role/ism_kana', 'role/khabar_kana']);
    expect(contextRoles(view, khabar)).toEqual(['role/ism_kana', 'role/khabar_kana']);
  });

  it('offers اسم إن and خبر إن after إنّ, the nearest governor winning', () => {
    const { view, parts } = typed('وَكَانُوا يَعْرِفُونَ أَنَّ الحِجَارَةَ', [
      'class/fiil',
      'class/fiil',
      'class/harf',
      'class/ism',
    ]);
    expect(contextRoles(view, parts[3] as never)).toEqual(['role/ism_inna', 'role/khabar_inna']);
    expect(contextRoles(view, parts[2] as never)).toEqual(['role/harf_nasikh']);
  });

  it('stops at an ordinary verb, and leaves out a role another word has', () => {
    let { view, parts } = typed('كَانَ آزَرُ يَبِيعُ الأَصْنَامَ', [
      'class/fiil',
      'class/ism',
      'class/fiil',
      'class/ism',
    ]);
    expect(contextRoles(view, parts[3] as never)).toEqual([]);
    const op = setRoleOp(view, (parts[1] as { id: string }).id, 'role/ism_kana');
    const doc = applyOp(view.doc, op as never).doc;
    view = makeView(doc);
    parts = partsInOrder(view);
    expect(contextRoles(view, parts[2] as never)).toEqual([]);
    // آزر keeps both: its own role is not "another word's".
    expect(contextRoles(view, parts[1] as never)).toEqual(['role/ism_kana', 'role/khabar_kana']);
  });

  it('suggests nothing without a governor before the word', () => {
    const { view, parts } = typed('قَرَأَ الطَّالِبُ', ['class/fiil', 'class/ism']);
    expect(contextRoles(view, parts[1] as never)).toEqual([]);
  });
});
