import { describe, expect, it } from 'vitest';
import { advisories } from '../src/advise/advisories.ts';
import {
  clauseFunctionOf,
  complexityOf,
  isDiscontinuous,
  positionOf,
} from '../src/model/derive.ts';
import { checkSchema } from '../src/model/doc.ts';
import { checkIntegrity } from '../src/model/integrity.ts';
import { allSelections, makeView } from '../src/model/view.ts';
import { exampleNames, exampleText, loadExample } from './examples.ts';
import { graph, group } from './model-fixtures.ts';

describe('the eight spec examples', () => {
  for (const name of exampleNames) {
    const doc = loadExample(name);

    it(`${name} validates against the schema (I8) and the integrity invariants (I1–I7)`, () => {
      expect(checkSchema(doc)).toEqual([]);
      expect(checkIntegrity(doc)).toEqual([]);
    });

    it(`${name} round-trips byte-stable`, () => {
      const text = exampleText(name);
      expect(`${JSON.stringify(JSON.parse(text), null, 2)}\n`.trimEnd()).toBe(text.trimEnd());
    });

    it(`${name} has no content-model advisories in any view (as tools/validate.py reports)`, () => {
      for (const select of allSelections(doc)) {
        const fit = advisories(doc, { select }).filter((a) =>
          /#(unexpected|missing|max)/.test(a.rule),
        );
        expect(fit).toEqual([]);
      }
    });
  }

  it('finds exactly the discontinuous groups tools/validate.py reports', () => {
    const found: string[] = [];
    for (const name of exampleNames) {
      const doc = loadExample(name);
      const hits = new Set<string>();
      for (const select of allSelections(doc)) {
        const v = makeView(doc, { select });
        for (const n of v.reached)
          if (n.kind === 'composition' && n.construction && isDiscontinuous(v, n)) hits.add(n.id);
      }
      found.push(...hits);
    }
    expect(found.sort()).toEqual(['ex03:n40', 'ex04:n10']);
  });

  it('derives positions from roles, and followers from what they follow', () => {
    const v = makeView(loadExample('ex01'));
    // ex01: قرأ الطالب كتاب النحو — the idafa is مفعول به (nasb); النحو is مضاف إليه (jarr).
    expect(positionOf(v, 'ex01:n2')).toBe('rafa');
    expect(positionOf(v, 'ex01:n5')).toBe('nasb');
    expect(positionOf(v, 'ex01:n4')).toBe('jarr');
  });

  it('derives clause functions: fixed by the role, by what a follower follows, by position', () => {
    const v7 = makeView(loadExample('ex07'));
    // ex07: two coordinated opening clauses. The first has the group's function; the second
    // follows a clause with no position.
    expect(clauseFunctionOf(v7, 'ex07:n10')).toBe('ibtidaiyya');
    expect(clauseFunctionOf(v7, 'ex07:n19')).toBe('tabia_li_ma_la_mahall');
    const v2 = makeView(loadExample('ex02'));
    expect(clauseFunctionOf(v2, 'ex02:n4')).toBe('khabariyya');
    // ex08: جواب الشرط is unknown until its edge has a position; then the position decides.
    const d8 = structuredClone(loadExample('ex08'));
    expect(clauseFunctionOf(makeView(d8), 'ex08:n76')).toBeUndefined();
    for (const n of Object.values(d8.nodes))
      if (n.kind === 'composition')
        for (const e of n.children) if (e.childId === 'ex08:n76') e.position = 'jazm';
    expect(clauseFunctionOf(makeView(d8), 'ex08:n76')).toBe('jawab_shart_jazim');
    // A group that is not a clause has no clause function, whatever its role.
    expect(clauseFunctionOf(makeView(loadExample('ex01')), 'ex01:n5')).toBeUndefined();
  });
});

describe('integrity catches broken data', () => {
  const base = () => structuredClone(loadExample('ex01'));
  it('I1: a dangling child', () => {
    const d = base();
    const n = d.nodes['ex01:n5'];
    if (n?.kind === 'composition' && n.children[0]) n.children[0].childId = 'nope';
    expect(checkIntegrity(d).map((i) => i.code)).toContain('I1');
  });
  it('I1: an unknown registry term (user/ terms are fine)', () => {
    const d = base();
    const leaf = d.nodes['ex01:n1'];
    if (leaf?.kind === 'leaf') leaf.wordClass = 'class/nope';
    expect(checkIntegrity(d).map((i) => i.code)).toContain('I1');
    if (leaf?.kind === 'leaf') leaf.wordClass = 'user/class/mine';
    expect(checkIntegrity(d)).toEqual([]);
  });
  it('I2: a cycle', () => {
    const d = base();
    const n = d.nodes['ex01:n5'];
    if (n?.kind === 'composition') n.children.push({ id: 'x', childId: 'ex01:n12', role: null });
    expect(checkIntegrity(d).map((i) => i.code)).toContain('I2');
  });
  it('I3: two parents in one view', () => {
    const d = base();
    const n = d.nodes['ex01:n5'];
    if (n?.kind === 'composition') n.children.push({ id: 'x', childId: 'ex01:n1', role: null });
    expect(checkIntegrity(d).map((i) => i.code)).toContain('I3');
  });
  it('I4: overlapping segments without a restored form', () => {
    const d = base();
    const s = d.segments['ex01:s2'];
    if (s) {
      s.span.start = 4;
      s.quote.exact = d.source.text.slice(4, s.span.end);
    }
    expect(checkIntegrity(d).map((i) => i.code)).toContain('I4');
  });
  it('I8: an unknown field', () => {
    const d = base() as unknown as Record<string, unknown>;
    d.extra = 1;
    expect(checkIntegrity(d as never).map((i) => i.code)).toEqual(['I8']);
  });
});

describe('clause functions inside a coordination', () => {
  const clause = (id: string) => group(id, 'cx/jumla_ismiyya');

  it('needs a head, and distinguishes a single word from a clause', () => {
    const coord = group('coord', 'cx/murakkab_atfi', ['follower', 'role/matuf']);
    const doc = graph(coord, clause('follower'));
    expect(clauseFunctionOf(makeView(doc), 'follower')).toBeUndefined();
    doc.nodes.head = { id: 'head', kind: 'implicit', implicitKind: 'mahdhuf' };
    coord.children.unshift({ id: 'head-edge', childId: 'head', role: 'role/matuf_alayh' });
    expect(clauseFunctionOf(makeView(doc), 'follower')).toBe('tabia_li_mufrad');
  });

  it('falls back to the position of the group only when known', () => {
    const wrapper = group('wrapper', null, ['coord', null]);
    const coord = group(
      'coord',
      'cx/murakkab_atfi',
      ['head', 'role/matuf_alayh'],
      ['follower', 'role/matuf'],
    );
    const doc = graph(wrapper, coord, clause('head'), clause('follower'));
    const fn = () => clauseFunctionOf(makeView(doc), 'follower');
    expect(fn()).toBeUndefined();
    const [edge] = wrapper.children;
    if (!edge) throw new Error('missing coordination');
    edge.position = 'rafa';
    expect(fn()).toBe('tabia_li_jumla_dhat_mahall');
    edge.position = 'none';
    expect(fn()).toBe('tabia_li_ma_la_mahall');
  });

  it('a khabar clause with a clause as its own khabar is both كبرى and صغرى', () => {
    const outer = group('outer', 'cx/jumla_ismiyya', ['middle', 'role/khabar']);
    const middle = group('middle', 'cx/jumla_ismiyya', ['inner', 'role/khabar']);
    const inner = clause('inner');
    const root = group('root', 'cx/nass', ['outer', 'role/jumla_ibtidaiyya']);
    const view = makeView(graph(root, outer, middle, inner));
    expect([root, outer, middle, inner].map((n) => complexityOf(view, n))).toEqual([
      undefined,
      'kubra',
      'kubra_wa_sughra',
      'sughra',
    ]);
  });
});
