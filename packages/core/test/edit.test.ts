import { describe, expect, it } from 'vitest';
import { advisories } from '../src/advise/advisories.ts';
import { newDoc } from '../src/model/create.ts';
import type { AnalysisDoc } from '../src/model/doc.ts';
import { integrityErrors } from '../src/model/integrity.ts';
import { docStatus, progress } from '../src/model/status.ts';
import { makeView } from '../src/model/view.ts';
import {
  addAlternativeOps,
  addImplicitOps,
  addSlotsOps,
  eraseOp,
  fillSlotOp,
  groupOp,
  hasBoth,
  isLabelled,
  isPartDone,
  leaveOutOp,
  moveOp,
  moveTargets,
  nextUnlabelled,
  partsInOrder,
  setClassOp,
  setPartClassOp,
  setRoleOp,
  setTypeOp,
  slotsOf,
  splitWordOps,
  writtenWords,
} from '../src/ops/edit.ts';
import { applyOp, type Op } from '../src/ops/ops.ts';

const ids = () => {
  let i = 0;
  return () => `t${i++}`;
};

function editor(text: string) {
  const newId = ids();
  let doc: AnalysisDoc = newDoc(text, newId);
  const run = (op: Op | null) => {
    if (!op) throw new Error('no op');
    doc = applyOp(doc, op).doc;
    expect(integrityErrors(doc)).toEqual([]);
  };
  return {
    get doc() {
      return doc;
    },
    view: () => makeView(doc),
    run,
    newId,
  };
}

describe('edit builders', () => {
  it('splits a word, keeps the first leaf, and re-cuts it', () => {
    const e = editor('ذَهَبْتُ مِنَ البَيْتِ');
    const first = partsInOrder(e.view())[0]?.id as string;
    e.run(setTypeOp(e.view(), first, 'fiil'));
    e.run(setRoleOp(e.view(), first, 'role/fiil'));
    e.run(splitWordOps(e.view(), 0, ['ذَهَبْ', 'تُ'], e.newId));
    let parts = partsInOrder(e.view());
    expect(parts.map((p) => p.text)).toEqual(['ذَهَبْ', 'تُ', 'مِنَ', 'البَيْتِ']);
    expect(parts[0]?.id).toBe(first);
    expect(parts[0]?.role).toBe('role/fiil');
    e.run(splitWordOps(e.view(), 0, ['ذَ', 'هَبْ', 'تُ'], e.newId));
    parts = partsInOrder(e.view());
    expect(parts.map((p) => p.text).slice(0, 3)).toEqual(['ذَ', 'هَبْ', 'تُ']);
    e.run(splitWordOps(e.view(), 0, ['ذَهَبْتُ'], e.newId));
    expect(partsInOrder(e.view()).map((p) => p.text)).toEqual(['ذَهَبْتُ', 'مِنَ', 'البَيْتِ']);
    expect(splitWordOps(e.view(), 0, ['ذَهَبْ', 'ت'], e.newId)).toBeNull();
  });

  it('a new type clears the role; the same type keeps it', () => {
    const e = editor('زَيْدٌ قَامَ');
    const z = partsInOrder(e.view())[0]?.id as string;
    e.run(setTypeOp(e.view(), z, 'ism'));
    e.run(setRoleOp(e.view(), z, 'role/mubtada'));
    expect(setTypeOp(e.view(), z, 'ism')).toBeNull();
    e.run(setTypeOp(e.view(), z, 'harf'));
    expect(partsInOrder(e.view())[0]?.role).toBeNull();
  });

  it('adds a hidden pronoun after a verb, in the same group, and erases it', () => {
    const e = editor('زَيْدٌ قَامَ');
    const q = partsInOrder(e.view())[1]?.id as string;
    e.run(
      addImplicitOps(
        e.view(),
        q,
        { implicitKind: 'mustatir', text: 'هو', wordClass: 'class/damir_mustatir' },
        e.newId,
      ),
    );
    const parts = partsInOrder(e.view());
    expect(parts.map((p) => p.text)).toEqual(['زَيْدٌ', 'قَامَ', '(هو)']);
    expect(parts[2]?.parentId).toBe(parts[1]?.parentId);
    e.run(eraseOp(e.view(), parts[2]?.id as string));
    expect(partsInOrder(e.view())).toHaveLength(2);
  });

  it('inserts before a written part, then beside the implied word, in tree and reading order', () => {
    const e = editor('زَيْدٌ قَامَ');
    const [z, q] = partsInOrder(e.view()).map((p) => p.id) as [string, string];
    const initial = e.doc;
    const before = addImplicitOps(
      e.view(),
      q,
      { implicitKind: 'mahdhuf', text: 'كائن', side: 'before' },
      e.newId,
    );
    if (!before) throw new Error('no op');
    const { doc, inverse } = applyOp(initial, before);
    expect(applyOp(doc, inverse).doc).toEqual(initial);
    e.run(before);
    const omitted = partsInOrder(e.view())[1]?.id as string;
    e.run(addImplicitOps(e.view(), omitted, { implicitKind: 'mustatir', text: 'هو' }, e.newId));
    const parts = partsInOrder(e.view());
    expect(parts.map((p) => p.text)).toEqual(['زَيْدٌ', '(كائن)', '(هو)', 'قَامَ']);
    expect(
      e
        .view()
        .parentOf.get(q)
        ?.parent.children.map((c) => c.childId),
    ).toEqual([z, omitted, parts[2]?.id, q]);
    expect(parts[2]?.node).toMatchObject({ anchor: { side: 'before' } });
  });

  it('groups non-adjacent parts in reading order, and ungroups', () => {
    const e = editor('أ ب ج د');
    const [a, b, c] = partsInOrder(e.view()).map((p) => p.id);
    e.run(groupOp(e.view(), [c as string, a as string], 'cx/murakkab_atfi', e.newId));
    const g = e.view().parentOf.get(a as string)?.parent;
    expect(g?.construction).toBe('cx/murakkab_atfi');
    expect(g?.children.map((x) => x.childId)).toEqual([a, c]);
    expect(e.view().parentOf.get(b as string)?.parent.id).not.toBe(g?.id);
    e.run(eraseOp(e.view(), g?.id as string));
    expect(e.view().parentOf.get(a as string)?.parent.id).toBe(
      e.view().parentOf.get(b as string)?.parent.id,
    );
  });

  it('orders a selected group by its first word and does not extract a selected descendant', () => {
    const e = editor('كتاب زيد جميل');
    const [book, owner, predicate] = partsInOrder(e.view()).map((p) => p.id) as [
      string,
      string,
      string,
    ];
    e.run(groupOp(e.view(), [book, owner], 'cx/murakkab_idafi', e.newId));
    const noun = e.view().parentOf.get(book)?.parent.id as string;
    e.run(groupOp(e.view(), [predicate, noun, owner], 'cx/jumla_ismiyya', e.newId));
    const sentence = e.view().parentOf.get(noun)?.parent;
    expect(sentence?.children.map((edge) => edge.childId)).toEqual([noun, predicate]);
    expect(e.view().parentOf.get(owner)?.parent.id).toBe(noun);
  });

  it('finds the next part that still needs a class or a role, wrapping round', () => {
    const e = editor('أ ب ج');
    const [a, b, c] = partsInOrder(e.view()).map((p) => p.id) as string[];
    e.run(setTypeOp(e.view(), b as string, 'ism'));
    e.run(setRoleOp(e.view(), b as string, 'role/fail'));
    expect(nextUnlabelled(e.view(), a as string)).toBe(c);
    expect(nextUnlabelled(e.view(), c as string)).toBe(a);
  });
});

describe('a box says the role, the class, both, or nothing (labelling flow v3)', () => {
  const part = (e: ReturnType<typeof editor>, i: number) => partsInOrder(e.view())[i];
  it('a part is done with a class alone, a role alone, or left out', () => {
    const e = editor('هَلْ ضَرَبَ زَيْدٌ تُ');
    const [hal, daraba, zayd, tu] = partsInOrder(e.view()).map((p) => p.id) as string[];
    e.run(setPartClassOp(e.view(), hal as string, 'class/harf_istifham'));
    e.run(setPartClassOp(e.view(), daraba as string, 'class/fiil_madi'));
    e.run(setRoleOp(e.view(), zayd as string, 'role/fail'));
    expect(partsInOrder(e.view()).map(isPartDone)).toEqual([true, true, true, false]);
    expect(progress(e.doc)).toMatchObject({ parts: 4, labelled: 3 });
    e.run(leaveOutOp(e.view(), tu as string));
    expect(isPartDone(part(e, 3) as never)).toBe(true);
    // No part's role is missing; only the sentence's own role (under the text) is open.
    expect(progress(e.doc)).toMatchObject({ labelled: 4, openEdges: 1, untypedGroups: 1 });
    // The sentence group still wants its construction.
    expect(docStatus(e.doc)).toBe('in_progress');
    // Ask both still wants the missing halves, never a part left out.
    expect(nextUnlabelled(e.view(), hal as string, { both: true })).toBe(daraba);
    expect(nextUnlabelled(e.view(), zayd as string, { both: true })).toBe(hal);
    expect(hasBoth(part(e, 3) as never)).toBe(true);
  });

  it('only a part with nothing recorded can be left out; a label clears the mark', () => {
    const e = editor('جَاءَتْ');
    const id = partsInOrder(e.view())[0]?.id as string;
    e.run(leaveOutOp(e.view(), id));
    expect(part(e, 0)?.node.attrs).toEqual({ 'attr/unlabelled': 'yes' });
    e.run(setRoleOp(e.view(), id, 'role/fiil'));
    expect(part(e, 0)?.node.attrs).toBeUndefined();
    expect(leaveOutOp(e.view(), id, true)).toBeNull();
    const f = editor('جَاءَتْ');
    const fid = partsInOrder(f.view())[0]?.id as string;
    f.run(leaveOutOp(f.view(), fid));
    f.run(setTypeOp(f.view(), fid, 'fiil'));
    expect(part(f, 0)?.node.attrs).toBeUndefined();
  });

  it('a group whose part is labelled by its type alone is not told it lacks that slot', () => {
    const e = editor('مِنَ البَيْتِ');
    const [min, bayt] = partsInOrder(e.view()).map((p) => p.id) as string[];
    e.run(setPartClassOp(e.view(), min as string, 'class/harf_jarr'));
    e.run(setRoleOp(e.view(), bayt as string, 'role/majrur'));
    e.run(groupOp(e.view(), [min as string, bayt as string], 'cx/jar_majrur', e.newId));
    expect(advisories(e.doc).map((a) => a.rule)).not.toContain('cx/jar_majrur#missing:harf_jarr');
    // With every role recorded, a missing slot is said again.
    e.run(setRoleOp(e.view(), min as string, 'role/mutaalliq'));
    expect(advisories(e.doc).map((a) => a.rule)).toContain('cx/jar_majrur#missing:harf_jarr');
  });

  it('a first class keeps the role; a change of type clears it', () => {
    const e = editor('زَيْدٌ');
    const id = partsInOrder(e.view())[0]?.id as string;
    e.run(setRoleOp(e.view(), id, 'role/mubtada'));
    e.run(setTypeOp(e.view(), id, 'ism'));
    expect(part(e, 0)?.role).toBe('role/mubtada');
    e.run(setPartClassOp(e.view(), id, 'class/alam'));
    expect(part(e, 0)?.role).toBe('role/mubtada');
    e.run(setPartClassOp(e.view(), id, 'class/harf_jarr'));
    expect(part(e, 0)?.role).toBeNull();
  });
});

describe('construction ranking (spec §7, question 2)', () => {
  it('ranks the iḍāfa first for a مضاف and a مضاف إليه, and the clause for فعل + فاعل', async () => {
    const { constructionsFor } = await import('../src/advise/compat.ts');
    expect(constructionsFor([{ role: 'role/mudaf' }, { role: 'role/mudaf_ilayh' }])[0]?.cx.id).toBe(
      'cx/murakkab_idafi',
    );
    expect(constructionsFor([{ role: 'role/harf_jarr' }, { role: 'role/majrur' }])[0]?.cx.id).toBe(
      'cx/jar_majrur',
    );
    const verbal = constructionsFor([
      { role: 'role/fiil' },
      { role: 'role/fail' },
      { role: 'role/maful_bih' },
    ]);
    expect(verbal[0]?.cx.id).toBe('cx/jumla_fiiliyya');
  });
});

describe('alternatives', () => {
  it('adds a role-only alternative and a structural copy that shares the words', () => {
    const e = editor('زَيْدٌ قَامَ');
    const [z, q] = partsInOrder(e.view()).map((p) => p.id) as [string, string];
    e.run(setTypeOp(e.view(), z, 'ism'));
    e.run(setRoleOp(e.view(), z, 'role/mubtada'));
    const sentence = e.view().parentOf.get(z)?.parent.id as string;
    // role-only
    const r1 = addAlternativeOps(e.view(), z, e.newId, { roleOnly: 'role/fail' });
    e.run(r1?.op ?? null);
    const picked = makeView(e.doc, {
      select: { [r1?.choiceId as string]: r1?.alternativeId as string },
    });
    expect(picked.parentOf.get(z)?.child.role).toBe('role/fail');
    expect(e.view().parentOf.get(z)?.child.role).toBe('role/mubtada');
    // structural copy of the sentence group
    const r2 = addAlternativeOps(e.view(), sentence, e.newId);
    e.run(r2?.op ?? null);
    const copy = makeView(e.doc, {
      select: { [r2?.choiceId as string]: r2?.alternativeId as string },
    });
    expect(copy.parentOf.get(q)?.parent.id).not.toBe(sentence);
    expect(partsInOrder(copy).map((p) => p.id)).toContain(q);
  });
});

describe('مقدم / مؤخر suggestions (spec §10.2)', () => {
  it('suggests مقدم for a fāʿil before its verb, unless it already says so', async () => {
    const { orderSuggestion } = await import('../src/advise/compat.ts');
    const { loadExample } = await import('./examples.ts');
    const doc = loadExample('ex02');
    const kufan = Object.values(doc.readings ?? {})[1]?.id as string;
    const v = makeView(doc, { readingId: kufan });
    expect(orderSuggestion(v, 'ex02:n1')).toBeUndefined(); // already qual/muqaddam
    const stripped = structuredClone(doc);
    const n10 = stripped.nodes['ex02:n10'];
    if (n10?.kind === 'composition' && n10.children[0]) delete n10.children[0].qualifiers;
    expect(orderSuggestion(makeView(stripped, { readingId: kufan }), 'ex02:n1')).toBe(
      'qual/muqaddam',
    );
    expect(orderSuggestion(makeView(stripped, { readingId: kufan }), 'ex02:n2')).toBe(
      'qual/muakhkhar',
    );
  });
});

describe('role menus for a part whose subclass is not known yet', () => {
  it('offers حرف جر to a part classified only as حرف', async () => {
    const { roleFit } = await import('../src/advise/compat.ts');
    const { roleOf } = await import('../src/registry/index.ts');
    const e = editor('مِنَ البَيْتِ');
    const id = partsInOrder(e.view())[0]?.id as string;
    e.run(setTypeOp(e.view(), id, 'harf'));
    const v = e.view();
    const fit = roleFit(
      v,
      roleOf('role/harf_jarr') as never,
      v.doc.nodes[id] as never,
      v.parentOf.get(id)?.parent.id,
    );
    expect(fit.fit).not.toBe('unlisted');
  });

  it('treats an acceptance limited to some schools like any other (schools are not checked)', async () => {
    const { roleFit } = await import('../src/advise/compat.ts');
    const e = editor('مِنَ البَيْتِ');
    const id = partsInOrder(e.view())[0]?.id as string;
    e.run(setTypeOp(e.view(), id, 'harf'));
    const v = e.view();
    const role = { id: 'role/x', accepts: [{ class: 'class/harf', schools: ['school/kufi'] }] };
    const fit = roleFit(v, role as never, v.doc.nodes[id] as never, undefined);
    expect(fit).toEqual({ fit: 'fits', failed: [] });
  });
});

describe('a fresh sentence', () => {
  it('leaves punctuation out of its words', () => {
    const d = newDoc('قال إبراهيم: ﴿مَا لَكُمْ لَا تَنْطِقُونَ﴾ ؟');
    expect(partsInOrder(makeView(d)).map((p) => p.text)).toEqual([
      'قال',
      'إبراهيم',
      'مَا',
      'لَكُمْ',
      'لَا',
      'تَنْطِقُونَ',
    ]);
    expect(integrityErrors(d)).toEqual([]);
  });
});

describe('top-down slots (spec §13.2)', () => {
  it('adds the required slots of a construction, fills one with a word, and removes a hole', () => {
    const e = editor('زَيْدٌ قَائِمٌ');
    const [z, q] = partsInOrder(e.view()).map((p) => p.id) as [string, string];
    const sentence = e.view().parentOf.get(z)?.parent.id as string;
    e.run({ op: 'construction.set', nodeId: sentence, construction: 'cx/jumla_ismiyya' });
    e.run(addSlotsOps(e.view(), sentence, e.newId));
    let slots = slotsOf(e.view(), sentence);
    const mubtada = slots.find((s) => s.role === 'role/mubtada');
    const khabar = slots.find((s) => s.role === 'role/khabar');
    expect(mubtada?.holes).toHaveLength(1);
    expect(khabar?.holes).toHaveLength(1);
    e.run(fillSlotOp(mubtada?.holes[0] as string, z));
    expect(e.view().parentOf.get(z)?.child.role).toBe('role/mubtada');
    slots = slotsOf(e.view(), sentence);
    expect(slots.find((s) => s.role === 'role/mubtada')).toMatchObject({ filled: 1, holes: [] });
    e.run({ op: 'slot.remove', edgeId: khabar?.holes[0] as string });
    expect(slotsOf(e.view(), sentence).find((s) => s.role === 'role/khabar')?.holes).toEqual([]);
    // A word can't fill a slot of a group inside itself (I2), and a filled slot can't be removed.
    expect(() =>
      applyOp(e.doc, {
        op: 'slot.remove',
        edgeId: e.view().parentOf.get(z)?.child.edge.id as string,
      }),
    ).toThrow();
    void q;
  });
});

describe('restored forms (gap G6)', () => {
  it("names a part by its restored form in the i'rab and the narrative; the diagram keeps the written text", async () => {
    const { irab } = await import('../src/project/irab.ts');
    const { narrative } = await import('../src/project/narrative.ts');
    const { scene } = await import('../src/diagram/scene.ts');
    const e = editor('عَمَّ يَتَسَاءَلُونَ');
    e.run(splitWordOps(e.view(), 0, ['عَ', 'مَّ'], e.newId));
    const [a, b] = partsInOrder(e.view());
    const segOf = (id: string) => {
      const n = e.doc.nodes[id];
      return n?.kind === 'leaf' ? n.segmentId : '';
    };
    e.run({ op: 'segment.setRestored', segmentId: segOf(a?.id as string), restored: 'عَنْ' });
    e.run({ op: 'segment.setRestored', segmentId: segOf(b?.id as string), restored: 'مَا' });
    e.run(setTypeOp(e.view(), a?.id as string, 'harf'));
    e.run(setTypeOp(e.view(), b?.id as string, 'ism'));
    const v = e.view();
    const labels = irab(e.doc, v).map((l) => l.label);
    expect(labels).toContain('عَنْ');
    expect(labels).toContain('مَا');
    // The narrative names words in their own form too, as Solving Tarkeeb does (اِسْمِ, p. 6).
    expect(narrative(e.doc, v).map((l) => l.text)).toEqual(['عَنْ = حرف.', 'مَا = اسم (Noun).']);
    const m = { sentence: () => 40, typeChip: () => 20, roleChip: () => 20, label: () => 20 };
    expect(
      scene(e.doc, m, v)
        .tiles.map((t) => t.text)
        .slice(0, 2),
    ).toEqual(['عَ', 'مَّ']);
  });
});

describe('حكاية advisory (gap G12)', () => {
  it('reports each use of the escape hatch as info', async () => {
    const { advisories } = await import('../src/advise/advisories.ts');
    const e = editor('مِنْ حَرْفُ جَرٍّ');
    const first = partsInOrder(e.view())[0]?.id as string;
    e.run(groupOp(e.view(), [first], 'cx/hikaya', e.newId));
    const gid = e.view().parentOf.get(first)?.parent.id as string;
    const after = advisories(e.doc, e.view()).filter((a) => a.rule === 'cx/hikaya#used');
    expect(after).toHaveLength(1);
    e.run({ op: 'construction.set', nodeId: gid, construction: null });
    expect(advisories(e.doc, e.view()).filter((a) => a.rule === 'cx/hikaya#used')).toEqual([]);
    e.run({ op: 'construction.set', nodeId: gid, construction: 'cx/hikaya' });
    const again = advisories(e.doc, e.view()).filter((a) => a.rule === 'cx/hikaya#used');
    expect(again[0]).toMatchObject({ severity: 'info', target: { node: gid } });
  });
});

describe('move (drag to reparent)', () => {
  it('moves a part into another group, clearing its role; reorders in place keeping it', () => {
    const e = editor('ذَهَبْتُ مِنَ البَيْتِ');
    const [a, b, c] = partsInOrder(e.view()).map((p) => p.id) as [string, string, string];
    e.run(setTypeOp(e.view(), c, 'ism'));
    e.run(setRoleOp(e.view(), c, 'role/majrur'));
    e.run(groupOp(e.view(), [a, b], null, e.newId));
    const g = e.view().parentOf.get(a)?.parent.id as string;
    // Into the group, between nothing and the end: role cleared.
    e.run(moveOp(e.view(), c, g));
    expect(e.view().parentOf.get(c)?.parent.id).toBe(g);
    expect(e.view().parentOf.get(c)?.child.role ?? null).toBeNull();
    // Reorder inside the same group: first place, role kept.
    e.run(setRoleOp(e.view(), c, 'role/majrur'));
    e.run(moveOp(e.view(), c, g, 0));
    const kids = (
      e.doc.nodes[g] as { children: { childId: string | null; role?: string | null }[] }
    ).children;
    expect(kids[0]?.childId).toBe(c);
    expect(kids[0]?.role).toBe('role/majrur');
  });

  it('refuses to move a group into itself or into something inside it', () => {
    const e = editor('ذَهَبْتُ مِنَ البَيْتِ');
    const [a, b] = partsInOrder(e.view()).map((p) => p.id) as [string, string];
    e.run(groupOp(e.view(), [a, b], null, e.newId));
    const inner = e.view().parentOf.get(a)?.parent.id as string;
    e.run(groupOp(e.view(), [inner], null, e.newId));
    const outer = e.view().parentOf.get(inner)?.parent.id as string;
    expect(moveOp(e.view(), outer, outer)).toBeNull();
    expect(moveOp(e.view(), outer, inner)).toBeNull();
    expect(moveTargets(e.view(), outer).map((n) => n.id)).not.toContain(inner);
  });
});

describe('editing labels and incomplete selections', () => {
  it('offers no part edits on the root or on a deleted selection', () => {
    const e = editor('قام');
    const v = e.view();
    const root = v.roots[0]?.id as string;
    const word = partsInOrder(v)[0]?.id as string;
    for (const id of [root, 'gone']) {
      expect(setTypeOp(v, id, 'ism')).toBeNull();
      expect(setPartClassOp(v, id, 'class/ism')).toBeNull();
      expect(setRoleOp(v, id, 'role/fail')).toBeNull();
      expect(leaveOutOp(v, id)).toBeNull();
      expect(eraseOp(v, id)).toBeNull();
      expect(addImplicitOps(v, id, { implicitKind: 'mustatir' }, e.newId)).toBeNull();
    }
    expect(groupOp(v, ['gone'], null, e.newId)).toBeNull();
    expect(moveOp(v, 'gone', root)).toBeNull();
    expect(moveOp(v, root, word)).toBeNull();
    expect(slotsOf(v, word)).toEqual([]);
    expect(addAlternativeOps(v, 'gone', e.newId)).toBeNull();
  });

  it('distinguishes a fully labelled part from a left-out or half-labelled part', () => {
    const e = editor('زيد');
    const id = partsInOrder(e.view())[0]?.id as string;
    const labelled = () => partsInOrder(e.view()).map(isLabelled);
    e.run(leaveOutOp(e.view(), id, true));
    expect(leaveOutOp(e.view(), id, true)).toBeNull();
    expect(labelled()).toEqual([false]);
    e.run(leaveOutOp(e.view(), id));
    expect(partsInOrder(e.view()).map(isPartDone)).toEqual([false]);
    e.run(setClassOp(id, 'class/alam'));
    expect(labelled()).toEqual([false]);
    expect(setPartClassOp(e.view(), id, 'class/alam')).toBeNull();
    e.run(setRoleOp(e.view(), id, 'role/fail'));
    expect(labelled()).toEqual([true]);
    e.run(setRoleOp(e.view(), id, null));
    expect(labelled()).toEqual([false]);
    e.run(setClassOp(id, undefined));
    expect(partsInOrder(e.view()).map(isPartDone)).toEqual([false]);
  });

  it('changing class clears stale voice but keeps gender; erase clears all labels in one undoable step', () => {
    const e = editor('زيد');
    const id = partsInOrder(e.view())[0]?.id as string;
    const target = { node: id };
    e.run(setClassOp(id, 'class/fiil_madi'));
    e.run({ op: 'attr.set', target, attr: 'attr/voice', value: 'majhul' });
    e.run({ op: 'attr.set', target, attr: 'attr/gender', value: 'mudhakkar' });
    e.run(setPartClassOp(e.view(), id, 'class/alam'));
    expect(e.doc.nodes[id]?.attrs).toEqual({ 'attr/gender': 'mudhakkar' });
    e.run(setRoleOp(e.view(), id, 'role/fail'));
    const before = e.doc;
    const erased = applyOp(before, eraseOp(e.view(), id) as Op);
    expect(partsInOrder(makeView(erased.doc))).toMatchObject([
      { id, wordClass: undefined, role: null },
    ]);
    expect(erased.doc.nodes[id]).not.toHaveProperty('attrs');
    expect(eraseOp(makeView(erased.doc), id)).toBeNull();
    expect(applyOp(erased.doc, erased.inverse).doc).toEqual(before);
  });
});

describe('written words and anchors', () => {
  it('reads original words and pieces by span, not insertion order or restored forms', () => {
    const e = editor('عَمَّ يَتَسَاءَلُونَ');
    expect(splitWordOps(e.view(), 2, ['عَمَّ'], e.newId)).toBeNull();
    expect(splitWordOps(e.view(), 0, ['عَمَّ'], e.newId)).toBeNull();
    e.run(splitWordOps(e.view(), 0, ['عَ', 'مَّ'], e.newId));
    const first = writtenWords(e.doc)[0]?.segments[0]?.id as string;
    e.run({ op: 'segment.setRestored', segmentId: first, restored: 'عَنْ' });
    const reversed = {
      ...e.doc,
      segments: Object.fromEntries(Object.entries(e.doc.segments).reverse()),
    };
    expect(writtenWords(reversed)).toMatchObject([
      {
        wordIndex: 0,
        text: 'عَمَّ',
        segments: [{ id: first, restored: 'عَنْ' }, { quote: { exact: 'مَّ' } }],
      },
      { wordIndex: 1, text: 'يَتَسَاءَلُونَ' },
    ]);
  });

  it('re-cuts a word even when its old leaves have been deleted', () => {
    const e = editor('كتابه');
    e.run(splitWordOps(e.view(), 0, ['كتاب', 'ه'], e.newId));
    for (const p of partsInOrder(e.view()))
      e.run({ op: 'node.delete', nodeId: p.id, mode: 'cascade' });
    e.run(splitWordOps(e.view(), 0, ['كتا', 'به'], e.newId));
    const segments = writtenWords(e.doc)[0]?.segments;
    expect(segments?.map((s) => s.quote.exact)).toEqual(['كتا', 'به']);
    expect(Object.values(e.doc.nodes).filter((n) => n.kind === 'leaf')).toMatchObject([
      { segmentId: segments?.[1]?.id },
    ]);
    expect(partsInOrder(e.view())).toEqual([]);
  });

  it('inherits an implicit anchor and records necessity even without an explicit class', () => {
    const e = editor('قم');
    const id = partsInOrder(e.view())[0]?.id as string;
    e.run(
      addImplicitOps(
        e.view(),
        id,
        { implicitKind: 'mustatir', necessity: 'wujuban', side: 'inside' },
        e.newId,
      ),
    );
    const hidden = partsInOrder(e.view())[1];
    expect(hidden?.node).toMatchObject({ necessity: 'wujuban', anchor: { side: 'inside' } });
    e.run(
      addImplicitOps(
        e.view(),
        hidden?.id as string,
        { implicitKind: 'mahdhuf', text: 'أنت' },
        e.newId,
      ),
    );
    expect(partsInOrder(e.view()).map((p) => [p.text, p.wordIndex])).toEqual([
      ['قم', 0],
      ['(∅)', 0],
      ['(أنت)', 0],
    ]);
  });

  it('uses the written segment but not the implied word’s side for an explicit inside anchor', () => {
    const e = editor('قم');
    const written = partsInOrder(e.view())[0]?.node;
    if (written?.kind !== 'leaf') throw new Error('expected a written verb');
    e.run(
      addImplicitOps(e.view(), written.id, { implicitKind: 'mahdhuf', side: 'before' }, e.newId),
    );
    const before = partsInOrder(e.view())[0]?.id as string;
    e.run(addImplicitOps(e.view(), before, { implicitKind: 'contained', side: 'inside' }, e.newId));
    expect(partsInOrder(e.view()).map((p) => p.node)).toContainEqual(
      expect.objectContaining({
        implicitKind: 'contained',
        anchor: { segmentId: written.segmentId, side: 'inside' },
      }),
    );
  });

  it('keeps detached additions after written parts and gives them a new edge when grouped', () => {
    const e = editor('قام');
    const id = partsInOrder(e.view())[0]?.id as string;
    e.run({ op: 'implicit.create', nodeId: 'hidden', implicitKind: 'mustatir' });
    expect(addImplicitOps(e.view(), 'hidden', { implicitKind: 'mahdhuf' }, e.newId)).toBeNull();
    e.run(groupOp(e.view(), ['hidden', id], null, e.newId));
    expect(
      e
        .view()
        .parentOf.get(id)
        ?.parent.children.map((x) => x.childId),
    ).toEqual([id, 'hidden']);
    expect(partsInOrder(e.view())[1]).toMatchObject({ id: 'hidden', wordIndex: -1 });
  });

  it('does not assign a parent when adding beside a root leaf', () => {
    const e = editor('قام');
    const id = partsInOrder(e.view())[0]?.id as string;
    e.run({ op: 'reparent', nodeId: id, newParentId: null });
    e.run(addImplicitOps(e.view(), id, { implicitKind: 'mustatir' }, e.newId));
    const implied = Object.values(e.doc.nodes).find((n) => n.kind === 'implicit');
    expect(implied).toMatchObject({ anchor: { side: 'after' } });
    expect(e.view().parentOf.has(implied?.id as string)).toBe(false);
  });

  it('renders placeholders rather than borrowing another word when a segment is missing', () => {
    const e = editor('قام زيد');
    const first = partsInOrder(e.view())[0]?.id as string;
    e.run(addImplicitOps(e.view(), first, { implicitKind: 'mustatir' }, e.newId));
    const damaged = structuredClone(e.doc);
    const leaf = damaged.nodes[first];
    if (leaf?.kind !== 'leaf') throw new Error('expected written word');
    delete damaged.segments[leaf.segmentId];
    expect(partsInOrder(makeView(damaged))).toMatchObject([
      { text: '()', wordIndex: -1 },
      { text: 'زيد', wordIndex: 1 },
      { text: '(∅)', wordIndex: -1 },
    ]);
  });
});

describe('additional readings of unfinished groups', () => {
  it('copies holes independently and reuses the same choice for the next labelled reading', () => {
    const e = editor('زيد');
    const sentence = partsInOrder(e.view())[0]?.parentId as string;
    expect(slotsOf(e.view(), sentence)).toEqual([]);
    e.run({ op: 'construction.set', nodeId: sentence, construction: 'cx/jumla_ismiyya' });
    e.run(addSlotsOps(e.view(), sentence, e.newId));
    expect(addSlotsOps(e.view(), sentence, e.newId)).toBeNull();
    const added = addAlternativeOps(e.view(), sentence, e.newId);
    if (!added) throw new Error('expected structural reading');
    e.run(added.op);
    const copy = makeView(e.doc, { select: { [added.choiceId]: added.alternativeId } });
    const other = partsInOrder(copy)[0]?.parentId as string;
    const holes = (id: string) => slotsOf(copy, id).flatMap((s) => s.holes);
    expect(holes(other)).toHaveLength(2);
    expect(holes(other).every((id) => !holes(sentence).includes(id))).toBe(true);
    expect(eraseOp(e.view(), added.choiceId)).toBeNull();
    expect(addAlternativeOps(e.view(), added.choiceId, e.newId)).toBeNull();
    const next = addAlternativeOps(e.view(), sentence, e.newId, {
      roleOnly: 'role/khabar',
      label: 'خبر',
    });
    expect(next?.choiceId).toBe(added.choiceId);
    e.run(next?.op ?? null);
    expect(e.doc.nodes[added.choiceId]).toMatchObject({
      alternatives: [
        { nodeId: sentence },
        { nodeId: other },
        { label: 'خبر', role: 'role/khabar' },
      ],
    });
  });
});
