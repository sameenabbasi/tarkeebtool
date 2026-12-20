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
    // الأصنام follows يبيع, not كان: a verb's roles, not كان's.
    expect(contextRoles(view, parts[3] as never)).toEqual(['role/fail', 'role/maful_bih']);
    const op = setRoleOp(view, (parts[1] as { id: string }).id, 'role/ism_kana');
    const doc = applyOp(view.doc, op as never).doc;
    view = makeView(doc);
    parts = partsInOrder(view);
    expect(contextRoles(view, parts[2] as never)).toEqual(['role/fiil']);
    // آزر keeps both: its own role is not "another word's".
    expect(contextRoles(view, parts[1] as never)).toEqual(['role/ism_kana', 'role/khabar_kana']);
  });

  it('reads the neighbours: حرف جر, demonstrative, repeated word, description, إضافة', () => {
    const at = (text: string, classes: string[], i: number) => {
      const { view, parts } = typed(text, classes);
      return contextRoles(view, parts[i] as never);
    };
    const I = 'class/ism';
    const H = 'class/harf';
    // في قرية: حرف جر, then مجرور.
    expect(at('في قَرْيَةٍ', [H, I], 0)).toEqual(['role/harf_jarr']);
    expect(at('في قَرْيَةٍ', [H, I], 1)[0]).toBe('role/majrur');
    // في هذه القرية: اسم الإشارة after the حرف جر is مجرور; القرية is مشار إليه.
    expect(at('في هذه القرية', [H, I, I], 2)[0]).toBe('role/mushar_ilayh');
    // After كان, a word right after في is في's مجرور, not كان's اسم.
    expect(at('كان في هذا', ['class/fiil', H, I], 2).slice(0, 2)).toEqual([
      'role/majrur',
      'role/ism_ishara',
    ]);
    expect(at('كان في هذا', ['class/fiil', H, I], 2)).not.toContain('role/ism_kana');
    // رجل مشهور مشهور جدا: موصوف, صفة, تأكيد, مفعول مطلق.
    const s = 'رَجُلٌ مَشْهُورٌ مَشْهُورٌ جِدًّا';
    expect(at(s, [I, I, I, I], 0)).toContain('role/manut');
    expect(at(s, [I, I, I, I], 1)[0]).toBe('role/naat');
    expect(at(s, [I, I, I, I], 2)[0]).toBe('role/tawkid');
    expect(at(s, [I, I, I, I], 3)[0]).toBe('role/maful_mutlaq');
    // بيت الله: مضاف, مضاف إليه.
    expect(at('بَيْتُ اللهِ كبير', [I, I, I], 0)).toContain('role/mudaf');
    expect(at('بَيْتُ اللهِ كبير', [I, I, I], 1)[0]).toBe('role/mudaf_ilayh');
    // و first in the sentence: استئناف before عطف.
    expect(at('و كان', [H, 'class/fiil'], 0).slice(0, 2)).toEqual([
      'role/harf_istinaf',
      'role/harf_atf',
    ]);
  });

  it('offers فاعل then مفعول به after a verb, and مبتدأ for a sentence’s first noun', () => {
    const { view, parts } = typed('قَرَأَ الطَّالِبُ', ['class/fiil', 'class/ism']);
    expect(contextRoles(view, parts[0] as never)).toEqual(['role/fiil']);
    expect(contextRoles(view, parts[1] as never)).toEqual(['role/fail', 'role/maful_bih']);
    const nominal = typed('الطَّالِبُ مُجْتَهِدٌ', ['class/ism', 'class/ism']);
    expect(contextRoles(nominal.view, nominal.parts[0] as never)).toContain('role/mubtada');
  });
});
