import { describe, expect, it } from 'vitest';
import { GEOMETRY, type Measure, scene } from '../src/diagram/scene.ts';
import { newDoc, newId } from '../src/model/create.ts';
import type { AnalysisDoc, CompositionNode } from '../src/model/doc.ts';
import { makeView } from '../src/model/view.ts';
import { splitWordOps } from '../src/ops/edit.ts';
import { applyOp } from '../src/ops/ops.ts';
import { exampleNames, loadExample } from './examples.ts';

const m: Measure = {
  sentence: (t) => 12 * t.length,
  typeChip: (t) => 7 * t.length,
  roleChip: (t) => 8 * t.length,
  label: (t) => 7 * t.length,
};

describe('diagram scene (spec §15)', () => {
  it('ex01: words, then the iḍāfa, then the clause, bottom-up', () => {
    const s = scene(loadExample('ex01'), m);
    expect(s.tiles.map((t) => t.text)).toEqual(['قَرَأَ', 'الطَّالِبُ', 'كِتَابَ', 'النَّحْوِ']);
    // right to left: each word is left of the one before it
    for (let i = 1; i < s.tiles.length; i++)
      expect((s.tiles[i]?.x ?? 0) < (s.tiles[i - 1]?.x ?? 0)).toBe(true);
    expect(s.tiles.map((t) => t.roleLabel)).toEqual(['فعل', 'فاعل', 'مضاف', 'مضاف إليه']);
    expect(s.tiles.map((t) => t.classLabel)).toEqual(['فعل ماض', 'اسم', 'اسم', 'اسم']);
    const [idafa, clause] = s.brackets;
    expect(idafa?.label.text).toBe('مركب إضافي');
    expect(idafa?.role?.text).toBe('مفعول به');
    expect(idafa?.position).toBe('nasb');
    expect(clause?.label.text).toBe('جملة فعلية خبرية');
    expect((clause?.row ?? 0) > (idafa?.row ?? 0)).toBe(true);
    expect(clause?.drops.map((d) => d.nodeId).sort()).toEqual(['ex01:n1', 'ex01:n2', 'ex01:n5']);
    // the mudaf shows its group's position (it is the head word)
    expect(s.tiles[2]?.position).toBe('nasb');
  });

  it('draws a dashed piece over non-members of a discontinuous group (ex03, ex04)', () => {
    for (const [name, id] of [
      ['ex03', 'ex03:n40'],
      ['ex04', 'ex04:n10'],
    ] as const) {
      const b = scene(loadExample(name), m).brackets.find((x) => x.nodeId === id);
      expect(b?.discontinuous, name).toBe(true);
      expect(
        b?.pieces.some((p) => p.dashed),
        name,
      ).toBe(true);
    }
  });

  it('draws relations only when asked, as arcs above the words', () => {
    const doc = loadExample('ex02');
    expect(scene(doc, m).arcs).toEqual([]);
    const s = scene(doc, m, {}, { relations: 'all' });
    expect(s.arcs.map((a) => a.type).sort()).toEqual(['rel/marji', 'rel/raabit']);
    expect(s.top).toBeGreaterThan(0);
  });

  it('reserves separate rows when relation captions collide despite disjoint arcs', () => {
    const doc = loadExample('ex01');
    doc.relations = {
      near: { id: 'near', type: 'rel/raabit', from: { node: 'ex01:n1' }, to: { node: 'ex01:n2' } },
      far: { id: 'far', type: 'rel/marji', from: { node: 'ex01:n3' }, to: { node: 'ex01:n4' } },
    };
    const measure = {
      sentence: () => 40,
      typeChip: () => 40,
      roleChip: () => 40,
      label: () => 220,
    };
    const s = scene(
      doc,
      measure,
      {},
      {
        relations: 'all',
        geometry: { ...GEOMETRY.standard, roomPerLetter: 0 },
      },
    );
    const [a, b] = s.arcs.map((arc) => arc.label);
    if (!a || !b) throw new Error('Both relation captions should be drawn');
    expect(a.x + a.width).toBeGreaterThan(b.x);
    expect(b.x + b.width).toBeGreaterThan(a.x);
    expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(a.height + s.geo.labelGap);
  });

  it('marks nodes reached through a choice', () => {
    const s = scene(loadExample('ex02'), m);
    expect(s.brackets.some((b) => b.choiceId === 'ex02:c13')).toBe(true);
  });

  for (const size of ['standard', 'compact'] as const)
    for (const name of exampleNames) {
      it(`${name} (${size}): every view lays out inside the host with parents below children`, () => {
        const doc = loadExample(name);
        const geo = GEOMETRY[size];
        for (const rd of [undefined, ...Object.values(doc.readings ?? {})]) {
          const v = makeView(doc, rd ? { readingId: rd.id } : {});
          const s = scene(doc, m, v, { relations: 'all', geometry: geo });
          expect(s.geo).toBe(geo);
          for (const t of s.tiles) {
            expect(t.x).toBeGreaterThanOrEqual(geo.sideMargin);
            expect(t.x + t.width).toBeLessThanOrEqual(s.width - geo.sideMargin);
          }
          // Words are wordGap apart, right to left; parts of a word partGap apart.
          for (let i = 1; i < s.tiles.length; i++) {
            const a = s.tiles[i - 1];
            const b = s.tiles[i];
            if (!a || !b) continue;
            const gap = a.x - (b.x + b.width);
            expect(gap).toBe(a.wordIndex === b.wordIndex ? geo.partGap : geo.wordGap);
          }
          // Labels and chips sit on the bracket rows of this geometry.
          const groups = new Map(s.brackets.map((b) => [b.nodeId, b]));
          for (const b of s.brackets) {
            expect(b.y).toBe(s.top + geo.bracketTop + b.row * geo.rowStep);
            expect(b.label.y).toBe(b.y + geo.labelGap);
            if (b.role) expect(b.role.height).toBe(geo.roleHeight);
            const last = b.role ?? b.label;
            expect(b.anchor.y).toBe(last.y + last.height);
            expect(b.anchor.y).toBeLessThanOrEqual(s.contentBottom);
            for (const d of b.drops) {
              const child = groups.get(d.nodeId);
              if (!child) continue;
              expect(child.row).toBeLessThan(b.row);
              expect(d.y1).toBe(child.anchor.y);
              expect(d.y1 + geo.labelGap).toBeLessThan(d.y2);
            }
          }
          for (const [i, { label: a }] of s.arcs.entries()) {
            expect(a.y).toBeGreaterThanOrEqual(geo.labelGap);
            expect(a.y + a.height).toBeLessThan(s.top + geo.tileY);
            for (const { label: b } of s.arcs.slice(i + 1)) {
              if (a.x >= b.x + b.width || b.x >= a.x + a.width) continue;
              expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(a.height);
            }
          }
          expect(s.height).toBeGreaterThan(s.contentBottom);
        }
      });
    }
});

describe('compact geometry (phones, docs/HANDOFF-mobile.md §3c)', () => {
  const doc = loadExample('ex01');
  const std = scene(doc, m);
  const cmp = scene(doc, m, {}, { geometry: GEOMETRY.compact });

  it('keeps the compact tile size and leaves vertical gaps around labels', () => {
    const c = GEOMETRY.compact;
    expect([c.sideMargin, c.wordGap, c.partGap]).toEqual([16, 32, 8]);
    expect([c.tileY, c.tileHeight]).toEqual([12, 64]);
    expect(c.tileY + c.tileHeight).toBeLessThan(c.typeY);
    expect(c.typeY + c.typeHeight).toBeLessThan(c.roleY);
    expect(c.roleY + c.roleHeight).toBeLessThan(c.barY);
    expect(c.barY + c.barHeight).toBeLessThan(c.bracketTop);
    expect(c.rowLabels).toBeNull();
  });

  it('is narrower and shorter than the standard drawing, with the same tiles and groups', () => {
    expect(cmp.width).toBeLessThan(std.width);
    expect(cmp.height).toBeLessThan(std.height);
    expect(cmp.tiles.map((t) => t.nodeId)).toEqual(std.tiles.map((t) => t.nodeId));
    expect(cmp.brackets.map((b) => [b.nodeId, b.row])).toEqual(
      std.brackets.map((b) => [b.nodeId, b.row]),
    );
    // As wide as the words (no minimum given): 16 px either side.
    expect(cmp.tiles.at(-1)?.x).toBe(16);
    const first = cmp.tiles[0];
    expect((first?.x ?? 0) + (first?.width ?? 0)).toBe(cmp.width - 16);
  });

  it('still lists the layers (rows) though it draws no captions', () => {
    expect(cmp.rows.map((r) => r.id)).toEqual(std.rows.map((r) => r.id));
  });
});

describe('minimum width (phase 3a: the scroller is the minimum, not 960)', () => {
  const doc = loadExample('ex01');

  it('is as wide as the words without one', () => {
    const s = scene(doc, m);
    const left = Math.min(...s.tiles.map((t) => t.x));
    expect(left).toBe(s.geo.sideMargin);
    expect(s.width).toBeLessThan(960);
  });

  it('centres a short sentence in a wider scroller, on whole pixels', () => {
    for (const size of ['standard', 'compact'] as const) {
      const bare = scene(doc, m, {}, { geometry: GEOMETRY[size] });
      const s = scene(doc, m, {}, { geometry: GEOMETRY[size], minWidth: bare.width + 101 });
      expect(s.width).toBe(bare.width + 101);
      const left = Math.min(...s.tiles.map((t) => t.x));
      const right = Math.max(...s.tiles.map((t) => t.x + t.width));
      expect(Math.abs(left - (s.width - right))).toBeLessThanOrEqual(1);
      for (const t of s.tiles) expect(Number.isInteger(t.x)).toBe(true);
    }
  });

  it('a sentence wider than the scroller keeps its own width (it scrolls)', () => {
    const bare = scene(doc, m, {}, { geometry: GEOMETRY.compact });
    const s = scene(doc, m, {}, { geometry: GEOMETRY.compact, minWidth: bare.width - 50 });
    expect(s.width).toBe(bare.width);
  });
});

describe('holes (top-down slots)', () => {
  it('draws an empty slot as a dashed role chip beside its group label', () => {
    const doc = loadExample('ex01');
    const withHole = applyOp(doc, {
      op: 'slot.add',
      parentId: 'ex01:n5',
      edgeId: 'hole',
      role: 'role/mudaf_ilayh',
    }).doc;
    const b = scene(withHole, m).brackets.find((x) => x.nodeId === 'ex01:n5');
    expect(b?.holes.map((h) => [h.edgeId, h.text])).toEqual([['hole', 'مضاف إليه']]);
    expect((b?.holes[0]?.x ?? 0) + (b?.holes[0]?.width ?? 0)).toBeLessThanOrEqual(b?.label.x ?? 0);
  });
});

describe('collapsed groups (gap G8)', () => {
  const doc = loadExample('ex01');
  const open = scene(doc, m);
  const idafa = open.brackets[0]?.nodeId as string;
  const s = scene(doc, m, makeView(doc), { collapsed: new Set([idafa]) });

  it('draws the group as one tile with its words, construction and role', () => {
    expect(s.tiles.map((t) => t.kind)).toEqual(['leaf', 'leaf', 'group']);
    const g = s.tiles[2];
    expect(g?.nodeId).toBe(idafa);
    expect(g?.text).toBe('كِتَابَ النَّحْوِ');
    expect(g?.classLabel).toBe('مركب إضافي');
    expect(g?.roleLabel).toBe('مفعول به');
    expect(g?.position).toBe('nasb');
  });

  it('drops the brackets inside it and keeps its parent attached to the tile', () => {
    expect(s.brackets.map((b) => b.label.text)).toEqual(['جملة فعلية خبرية']);
    expect(s.brackets[0]?.drops.map((d) => d.nodeId).sort()).toEqual(
      ['ex01:n1', 'ex01:n2', idafa].sort(),
    );
    expect(s.height).toBeLessThan(open.height);
  });

  it('an inner collapsed group under a collapsed one is covered by the outer', () => {
    const clause = open.brackets[1]?.nodeId as string;
    const both = scene(doc, m, makeView(doc), { collapsed: new Set([idafa, clause]) });
    expect(both.tiles).toHaveLength(1);
    expect(both.tiles[0]?.nodeId).toBe(clause);
    expect(both.brackets).toHaveLength(0);
  });
});

function group(doc: AnalysisDoc, id: string): CompositionNode {
  const node = doc.nodes[id];
  if (node?.kind !== 'composition') throw new Error(`Expected group ${id}`);
  return node;
}

describe('unfinished diagrams', () => {
  it('shows only the words until a part is done, including when deliberately left out', () => {
    const doc = newDoc('قام زيد');
    const blank = scene(doc, m);
    expect(blank.rows.map((r) => r.id)).toEqual(['words']);
    expect(blank.height).toBe(
      blank.geo.tileY + blank.geo.tileHeight + blank.geo.bottomPaddingWordsOnly,
    );
    expect(blank.tiles.map((t) => t.done)).toEqual([false, false]);
    const leaf = Object.values(doc.nodes).find((n) => n.kind === 'leaf');
    if (!leaf) throw new Error('Expected first word');
    leaf.attrs = { 'attr/unlabelled': 'yes' };
    const started = scene(doc, m);
    expect(started.tiles[0]).toMatchObject({
      leftOut: true,
      done: true,
      classLabel: '',
      roleLabel: '',
    });
    expect(started.rows.map((r) => r.id)).toEqual(['words', 'groups']);
    expect(started.brackets[0]).toMatchObject({ untyped: true, label: { text: 'التركيب؟' } });
    expect(started.height).toBe(started.contentBottom + started.geo.bottomPadding);
  });

  it('draws an unanchored omission even with no written words', () => {
    const doc = newDoc('…');
    doc.nodes.ghost = { id: 'ghost', kind: 'implicit', implicitKind: 'mahdhuf' };
    doc.roots.push('ghost');
    expect(scene(doc, m).tiles).toMatchObject([
      { kind: 'implicit', text: '(∅)', edgeId: null, done: false },
    ]);
  });

  it('places an after-anchor past the whole split word and keeps that order when folded', () => {
    const doc = newDoc('وكتب زيد');
    const word = Object.values(doc.segments).find((s) => s.wordIndex === 0);
    const sentence = Object.values(doc.nodes).find(
      (n) => n.kind === 'composition' && !n.construction,
    );
    if (!word || sentence?.kind !== 'composition') throw new Error('Expected a sentence');
    doc.nodes.ghost = {
      id: 'ghost',
      kind: 'implicit',
      implicitKind: 'mahdhuf',
      text: 'هو',
      anchor: { segmentId: word.id, side: 'after' },
    };
    sentence.children.push({ id: 'edge', childId: 'ghost', role: null });
    const split = splitWordOps(makeView(doc), 0, ['و', 'كتب'], newId);
    if (!split) throw new Error('Expected split');
    const { doc: parts } = applyOp(doc, split);
    expect(scene(parts, m).tiles.map((t) => t.text)).toEqual(['و', 'كتب', '(هو)', 'زيد']);
    const folded = scene(parts, m, {}, { collapsed: new Set([sentence.id]) });
    expect(folded.tiles).toMatchObject([{ kind: 'group', text: 'وكتب (هو) زيد', done: true }]);
  });

  it('gives an undrawn child group a short tick and ignores children with only holes', () => {
    const doc = loadExample('ex01');
    const clause = group(doc, 'ex01:n8');
    doc.roots = [clause.id];
    clause.children = [
      { id: 'one', childId: 'bare', role: null },
      { id: 'two', childId: 'empty', role: null },
      { id: 'hole', childId: null, role: null },
    ];
    doc.nodes.bare = {
      id: 'bare',
      kind: 'composition',
      construction: null,
      children: [{ id: 'three', childId: 'ex01:n5', role: null }],
    };
    doc.nodes.empty = {
      id: 'empty',
      kind: 'composition',
      construction: 'cx/murakkab_idafi',
      children: [{ id: 'slot', role: 'role/mudaf', childId: null }],
    };
    const s = scene(doc, m);
    expect(s.tiles.map((t) => t.nodeId)).toEqual(['ex01:n3', 'ex01:n4']);
    expect(s.brackets.map((b) => b.nodeId)).toEqual(['ex01:n5', clause.id]);
    const b = s.brackets[1];
    expect(b).toMatchObject({
      edgeId: null,
      holes: [{ edgeId: 'hole', text: '؟' }],
      drops: [{ nodeId: 'bare' }],
    });
    expect(b?.drops[0]?.y1).toBe((b?.y ?? 0) - s.geo.tick);
  });

  it('packs colliding sibling labels into separate rows on the same level', () => {
    const doc = loadExample('ex01');
    const clause = group(doc, 'ex01:n8');
    doc.nodes.pair = {
      id: 'pair',
      kind: 'composition',
      construction: 'cx/jumla_fiiliyya',
      children: clause.children.splice(0, 2),
    };
    clause.children.unshift({ id: 'first', childId: 'pair', role: null });
    const s = scene(doc, { ...m, label: () => 640 });
    expect(s.brackets.map((b) => [b.nodeId, b.level, b.row])).toEqual([
      ['pair', 1, 0],
      ['ex01:n5', 1, 1],
      ['ex01:n8', 2, 2],
    ]);
  });
});

describe('labels and arcs across readings', () => {
  it('keeps the chosen leaf marker and readable custom labels without an overlay', () => {
    const doc = loadExample('ex01');
    const clause = group(doc, 'ex01:n8');
    clause.facets = { 'facet/structure': 'خاصة' };
    group(doc, 'ex01:n5').construction = 'user/cx/my_phrase';
    const subject = doc.nodes['ex01:n2'];
    if (subject?.kind !== 'leaf') throw new Error('Expected subject');
    subject.wordClass = 'user/class/my_noun';
    doc.nodes.pick = {
      id: 'pick',
      kind: 'choice',
      alternatives: [
        {
          id: 'custom',
          nodeId: subject.id,
          role: 'user/role/my_subject',
          qualifiers: ['user/qual/first'],
        },
        { id: 'regular', nodeId: subject.id },
      ],
    };
    clause.children[1] = { id: 'subject', childId: 'pick', role: 'role/fail' };
    const s = scene(doc, m);
    expect(s.tiles[1]).toMatchObject({
      choiceId: 'pick',
      classLabel: 'my noun',
      roleLabel: 'my subject first',
    });
    expect(s.brackets.map((b) => b.label.text)).toEqual(['my phrase', 'جملة خاصة']);
    expect(scene(doc, m, { select: { pick: 'regular' } }).tiles[1]?.roleLabel).toBe('فاعل');
  });

  it('filters by relation type, names either end of a stub and omits wholly off-page arcs', () => {
    const doc = loadExample('ex01');
    const word = { node: 'ex01:n2' };
    const outside = { external: { doc: '56:77' } };
    doc.relations = {
      cross: { id: 'cross', type: 'rel/xref', from: word, to: outside },
      governor: {
        id: 'governor',
        type: 'rel/amil',
        from: { abstract: 'abstract/ibtida' },
        to: word,
      },
      hidden: { id: 'hidden', type: 'rel/xref', from: { context: 'elsewhere' }, to: outside },
      other: { id: 'other', type: 'user/rel/see_also', from: word, to: { context: 'before' } },
    };
    const selected = scene(doc, m, {}, { relations: new Set(['rel/xref', 'rel/amil']) });
    expect(selected.arcs.map((a) => [a.relationId, a.stub])).toEqual([
      ['cross', '56:77'],
      ['governor', 'الابتداء'],
    ]);
    const all = scene(doc, m, {}, { relations: 'all' });
    expect(all.arcs.map((a) => a.label.text)).toContain('see also ← before');
    expect(all.top - selected.top).toBe(all.geo.arcLevel);
  });

  it('anchors a choice inside a folded group to the group, not to an inactive alternative', () => {
    const doc = loadExample('ex01');
    const phrase = group(doc, 'ex01:n5');
    doc.nodes.also = { id: 'also', kind: 'leaf', segmentId: 'ex01:s3' };
    doc.nodes.pick = {
      id: 'pick',
      kind: 'choice',
      alternatives: [
        { id: 'a', nodeId: 'ex01:n3' },
        { id: 'b', nodeId: 'also' },
      ],
    };
    phrase.children[0] = { id: 'first', childId: 'pick', role: 'role/mudaf' };
    const from = { node: 'ex01:n2' };
    doc.relations = {
      active: { id: 'active', type: 'rel/coref', from, to: { node: 'pick' } },
      inactive: { id: 'inactive', type: 'rel/coref', from, to: { node: 'also' } },
    };
    const s = scene(doc, m, {}, { relations: 'all', collapsed: new Set([phrase.id]) });
    const centre = s.tiles.find((t) => t.nodeId === phrase.id)?.centre;
    const arc = s.arcs.find((a) => a.relationId === 'active');
    expect(arc?.d.endsWith(` ${centre} ${s.top + s.geo.tileY}`)).toBe(true);
    const inactive = s.arcs.find((a) => a.relationId === 'inactive');
    expect(inactive?.label.text).toBe('الإحالة');
    expect(inactive?.d).not.toBe(arc?.d);
  });
});

describe('partial documents before integrity repair', () => {
  it('does not invent endpoints for missing nodes or an unresolved choice', () => {
    const doc = loadExample('ex01');
    doc.nodes.pick = { id: 'pick', kind: 'choice', alternatives: [] };
    doc.relations.link = {
      id: 'link',
      type: 'rel/coref',
      from: { node: 'missing' },
      to: { node: 'pick' },
    };
    const s = scene(doc, m, {}, { relations: 'all' });
    expect(s.arcs).toEqual([]);
    expect(s.top).toBe(0);
    expect(s.tiles).toHaveLength(4);
  });

  it('keeps a label with a missing span without attaching it to an unrelated word', () => {
    const doc = loadExample('ex01');
    delete doc.segments['ex01:s3'];
    delete doc.segments['ex01:s4'];
    const s = scene(doc, m);
    expect(s.brackets[0]).toMatchObject({ nodeId: 'ex01:n5', x1: 0, x2: 0, drops: [], pieces: [] });
    expect(s.brackets[1]?.drops.map((d) => d.nodeId).sort()).toEqual(['ex01:n1', 'ex01:n2']);
  });

  it('shows a shared word only under its first parent when both groups are folded', () => {
    const doc = loadExample('ex01');
    doc.nodes.copy = {
      ...group(doc, 'ex01:n5'),
      id: 'copy',
      children: [{ id: 'duplicate', childId: 'ex01:n3', role: 'role/mudaf' }],
    };
    doc.roots.push('copy');
    const s = scene(doc, m, {}, { collapsed: new Set(['ex01:n5', 'copy']) });
    expect(s.tiles.map((t) => t.nodeId)).toEqual(['ex01:n1', 'ex01:n2', 'ex01:n5']);
    expect(s.tiles[2]?.text).toBe('كِتَابَ النَّحْوِ');
  });
});
