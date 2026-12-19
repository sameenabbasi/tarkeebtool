import { describe, expect, it, vi } from 'vitest';
import { newDoc } from '../src/model/create.ts';
import { integrityErrors } from '../src/model/integrity.ts';
import { makeView } from '../src/model/view.ts';
import { groupOp, partsInOrder } from '../src/ops/edit.ts';
import { applyOp } from '../src/ops/ops.ts';
import { expandPresetOps, parsePreset, presetArity, presets } from '../src/ops/presets.ts';
import { narrativeText } from '../src/project/narrative.ts';
import * as registry from '../src/registry/index.ts';

describe('presets from the registry (spec §5)', () => {
  it('parses every preset in the registry', () => {
    for (const p of presets()) expect(() => parsePreset(p.expands_to), p.id).not.toThrow();
    expect(presetArity('preset/khabar_shibh_jumla_ism')).toBe(2);
    expect(presetArity('preset/tahdhir')).toBe(1);
  });

  it('builds the shibh-jumla khabar with an implied كائن and a hidden pronoun (ex05, first analysis)', () => {
    let i = 0;
    const newId = () => `p${i++}`;
    let doc = newDoc('زَيْدٌ فِي الدَّارِ', newId);
    const [zayd, fi, dar] = partsInOrder(makeView(doc)).map((p) => p.id) as [
      string,
      string,
      string,
    ];
    const pp = groupOp(makeView(doc), [fi, dar], 'cx/jar_majrur', newId);
    doc = applyOp(doc, pp as never).doc;
    const ppId = (pp as { nodeId: string }).nodeId;
    const op = expandPresetOps(makeView(doc), 'preset/khabar_shibh_jumla_ism', [zayd, ppId], newId);
    doc = applyOp(doc, op as never).doc;
    expect(integrityErrors(doc)).toEqual([]);
    const v = makeView(doc);
    const parts = partsInOrder(v).map((p) => p.text);
    expect(parts).toEqual(
      ['زَيْدٌ', '(كائن)', '()', 'فِي', 'الدَّارِ'].map((x) => (x === '()' ? '(∅)' : x)),
    );
    expect(v.parentOf.get(zayd)?.child.role).toBe('role/mubtada');
    expect(v.parentOf.get(ppId)?.child.role).toBe('role/mutaalliq');
    const sentence = v.parentOf.get(zayd)?.parent;
    expect(sentence?.construction).toBe('cx/jumla_ismiyya');
    expect(narrativeText(doc)).toContain('join up to become the خبر');
  });

  it('tahdhir wraps one noun in an imperative clause with an implied verb', () => {
    let i = 0;
    const newId = () => `t${i++}`;
    let doc = newDoc('الأَسَدَ', newId);
    const [asad] = partsInOrder(makeView(doc)).map((p) => p.id) as [string];
    doc = applyOp(
      doc,
      expandPresetOps(makeView(doc), 'preset/tahdhir', [asad], newId) as never,
    ).doc;
    const v = makeView(doc);
    expect(v.parentOf.get(asad)?.child.role).toBe('role/maful_bih');
    expect(partsInOrder(v).map((p) => p.text)).toEqual(['(احذر)', '(∅)', 'الأَسَدَ']);
  });
});

describe('preset syntax', () => {
  it.each([
    ['host{fail $1}', 'expected : at 10'],
    ['implicit(هو', 'missing )'],
    ['$word', 'bad pick at 1'],
    ['host{fail: ?}', 'unexpected ?'],
    ['host{$1}', 'bad slot at 5'],
    ['$1 $2', 'trailing $2'],
  ])('reports the malformed part of %s', (source, error) => {
    expect(() => parsePreset(source)).toThrow(error);
  });

  it('retains hints, implicit references and ordered alternatives', () => {
    expect(
      parsePreset(
        ' host{..., fiil: implicit(= fiil of $2), fail: $1(زيد), khabar: implicit(كائن | مستقر)} ',
      ),
    ).toEqual({
      t: 'cx',
      host: true,
      cx: '',
      entries: [
        {
          role: 'role/fiil',
          node: { t: 'implicit', mustatir: false, texts: [], from: 'fiil of $2' },
        },
        { role: 'role/fail', node: { t: 'pick', n: 1, hint: 'زيد' } },
        { role: 'role/khabar', node: { t: 'implicit', mustatir: false, texts: ['كائن', 'مستقر'] } },
      ],
    });
  });
});

describe('preset selections and anchors', () => {
  it('declines unknown presets and incomplete selections', () => {
    const v = makeView(newDoc('زيد'));
    expect(presetArity('preset/missing')).toBe(0);
    expect(expandPresetOps(v, 'preset/missing', [], () => 'unused')).toBeNull();
    expect(expandPresetOps(v, 'preset/tahdhir', [], () => 'unused')).toBeNull();
  });

  it('inserts the parenthesis of ikhtisas in the host while keeping the pick inside it', () => {
    let i = 0;
    const id = () => `h${i++}`;
    const doc = newDoc('نحن العرب', id);
    const v = makeView(doc);
    const [first, pick] = partsInOrder(v);
    if (!first || !pick) throw new Error('expected two words');
    const op = expandPresetOps(v, 'preset/ikhtisas', [pick.id], id);
    if (!op) throw new Error('expected host preset');
    const changed = makeView(applyOp(doc, op).doc);
    const clause = changed.parentOf.get(pick.id)?.parent;
    expect(changed.parentOf.get(pick.id)?.child.role).toBe('role/maful_bih');
    expect(changed.parentOf.get(clause?.id as string)).toMatchObject({
      parent: { id: first.parentId },
      child: { role: 'role/jumla_mutarida' },
    });
    expect(partsInOrder(changed).map((p) => p.text)).toEqual(['نحن', '(أخص)', '(∅)', 'العرب']);
  });

  it('inherits the first available segment when the local pick is an empty group', () => {
    let i = 0;
    const id = () => `p${i++}`;
    const initial = newDoc('زيد', id);
    const first = partsInOrder(makeView(initial))[0];
    if (first?.node.kind !== 'leaf' || !first.parentId) throw new Error('expected a leaf');
    const doc = applyOp(initial, { op: 'reparent', nodeId: first.id, newParentId: null }).doc;
    const op = expandPresetOps(
      makeView(doc),
      'preset/khabar_shibh_jumla_ism',
      [first.id, first.parentId],
      id,
    );
    if (!op) throw new Error('expected khabar preset');
    const result = applyOp(doc, op).doc;
    const implied = Object.values(result.nodes).filter((n) => n.kind === 'implicit');
    const anchor = { segmentId: first.node.segmentId, side: 'before' };
    expect(implied).toMatchObject([
      { text: 'كائن', anchor },
      { implicitKind: 'mustatir', anchor },
    ]);
  });

  it('searches past an unanchored implied child to find the next segment in a picked group', () => {
    let i = 0;
    const id = () => `a${i++}`;
    const initial = newDoc('الأسد', id);
    const first = partsInOrder(makeView(initial))[0];
    if (first?.node.kind !== 'leaf' || !first.parentId) throw new Error('expected a leaf');
    const doc = applyOp(initial, {
      op: 'batch',
      label: 'implied before noun',
      ops: [
        { op: 'implicit.create', nodeId: 'missing', implicitKind: 'mahdhuf' },
        {
          op: 'reparent',
          nodeId: 'missing',
          newParentId: first.parentId,
          edgeId: 'missing-edge',
          index: 0,
        },
      ],
    }).doc;
    const op = expandPresetOps(makeView(doc), 'preset/tahdhir', [first.parentId], id);
    if (!op) throw new Error('expected warning preset');
    const changed = applyOp(doc, op).doc;
    expect(partsInOrder(makeView(changed)).map((p) => [p.text, p.wordIndex])).toEqual([
      ['(احذر)', 0],
      ['(∅)', 0],
      ['الأسد', 0],
      ['(∅)', -1],
    ]);
  });

  it('an unresolved choice supplies neither order nor an anchor, and still fails integrity', () => {
    let i = 0;
    const id = () => `u${i++}`;
    const doc = newDoc('زيد', id);
    // An incomplete import may reach the builders before validation (I6).
    doc.nodes.pending = { id: 'pending', kind: 'choice', alternatives: [] };
    const v = makeView(doc);
    const word = partsInOrder(v)[0];
    if (word?.node.kind !== 'leaf') throw new Error('expected a leaf');
    const picks = ['pending', word.id];
    expect(groupOp(v, picks, null, id)).toMatchObject({ childIds: [word.id, 'pending'] });
    const op = expandPresetOps(v, 'preset/nida_sibawayh', picks, id);
    if (op?.op !== 'batch') throw new Error('expected vocative preset');
    expect(op.ops.find((o) => o.op === 'implicit.create')?.anchor).toEqual({
      segmentId: word.node.segmentId,
      side: 'before',
    });
    expect(() => applyOp(doc, op)).toThrow('choice pending has no alternative');
  });

  it('can prepare an entirely implied host entry without a selection or a drawn anchor', () => {
    // The preset language allows a host with no $n, unlike the current registry examples.
    const lookup = vi.spyOn(registry, 'presetOf').mockReturnValue({
      id: 'preset/implied',
      ar: 'مقدر',
      expands_to: 'host{fiil: implicit(أخص)}',
    });
    try {
      const doc = newDoc('نحن');
      const op = expandPresetOps(makeView(doc), 'preset/implied', [], () => 'implied');
      if (!op) throw new Error('expected implied entry');
      const changed = applyOp(doc, op).doc;
      expect(changed.nodes.implied).toEqual({
        id: 'implied',
        kind: 'implicit',
        implicitKind: 'muqaddar',
        text: 'أخص',
      });
      expect(changed.roots).toEqual(doc.roots);
    } finally {
      lookup.mockRestore();
    }
  });
});
