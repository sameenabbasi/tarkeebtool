import * as core from '@tarkeeb/core';
import { canFill, focusGraph, graphTermOf, searchGraph } from '@tarkeeb/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  askable,
  askedNodes,
  askKinds,
  baseState,
  closedFocus,
  countsLine,
  crumbsOf,
  flipFocus,
  focusOpenKey,
  isOpenIn,
  keptQuestion,
  litPath,
  newlyOpened,
  noMatch,
  pickLine,
  resultGroups,
  resultsLine,
  revealed,
  SUGGESTIONS,
  termOfNode,
  trailOf,
  withTrail,
} from './search.ts';

const term = (id: string) => graphTermOf(id) as NonNullable<ReturnType<typeof graphTermOf>>;

afterEach(() => vi.restoreAllMocks());

describe('results', () => {
  it('announces nothing for a missing term and omits absent translations and summaries', () => {
    expect(pickLine('user/role/missing')).toBe('');
    vi.spyOn(core, 'focusSummary').mockReturnValueOnce('');
    expect(pickLine('role/khabar_la')).toBe('خبر لا التي لنفي الجنس.');
  });

  it('only close matches: one group, "Close matches for “majoor”"', () => {
    const groups = resultGroups('majoor', searchGraph('majoor'));
    expect(groups).toHaveLength(1);
    expect(groups[0]?.caption).toBe('Close matches for “majoor”');
    expect(groups[0]?.terms[0]?.id).toBe('role/majrur');
  });

  it('grouped by kind with counts, the group of the best hit first', () => {
    const groups = resultGroups('jumla', searchGraph('jumla'));
    expect(groups[0]?.id).toBe('cat');
    expect(groups[0]?.terms[0]?.id).toBe('cat/jumla');
    for (const g of groups) expect(g.caption).toMatch(new RegExp(` · ${g.terms.length}$`));
    expect(groups.map((g) => g.caption.split(' · ')[0])).toContain('Constructions');
    expect(resultGroups('', [])).toEqual([]);
  });

  it('counts, results and the pick in words', () => {
    expect(countsLine(term('role/majrur'))).toBe('in 1 · takes 4');
    expect(resultsLine(8)).toBe('8 results');
    expect(resultsLine(1)).toBe('1 result');
    expect(resultsLine(0)).toBe('No results');
    expect(pickLine('role/majrur')).toBe(
      'مجرور, object of a preposition: used in 1 construction, filled by 4 kinds of filler.',
    );
    expect(SUGGESTIONS.every((id) => graphTermOf(id))).toBe(true);
  });
});

// Latin-keyboard search (docs/latin-search.md): the field finds Arabic from Latin letters, and a
// miss says how the query was read.
describe('a Latin keyboard finds Arabic terms', () => {
  it('mjrwr is مجرور: roles first, then the constructions that hold it, with counts', () => {
    const groups = resultGroups('mjrwr', searchGraph('mjrwr'));
    expect(groups[0]?.id).toBe('role');
    expect(groups[0]?.terms[0]?.id).toBe('role/majrur');
    expect(groups.flatMap((g) => g.terms.map((t) => t.id))).toContain('cx/jar_majrur');
    for (const g of groups) expect(g.caption).toMatch(new RegExp(` · ${g.terms.length}$`));
  });

  it.each([
    ['fa3l', 'role/fail'],
    ['mbtda', 'role/mubtada'],
    ['mf3wl bh', 'role/maful_bih'],
    ['mDaf ilyh', 'role/mudaf_ilayh'],
    ['Dmyr mtSl', 'class/damir_muttasil'],
    ['jmlh', 'cat/jumla'],
    ['jmlt f3lyt', 'cx/jumla_fiiliyya'],
  ])('%s puts %s first', (q, id) => {
    expect(searchGraph(q)[0]?.term.id).toBe(id);
    expect(resultGroups(q, searchGraph(q)).flatMap((g) => g.terms)[0]?.id).toBe(id);
  });

  it('the question field searches the other side’s kinds the same way', () => {
    expect(searchGraph('jmlh', ['cx', 'cat', 'class'])[0]?.term.id).toBe('cat/jumla');
    expect(searchGraph('fa3l', ['cx', 'cat', 'class']).map((h) => h.term.kind)).not.toContain(
      'role',
    );
  });

  it('English and transliterations still find what they found', () => {
    expect(searchGraph('direct object')[0]?.term.id).toBe('role/maful_bih');
    expect(searchGraph('majrur')[0]?.term.id).toBe('role/majrur');
    expect(searchGraph('مجرور')[0]?.term.id).toBe('role/majrur');
    expect(resultGroups('majoor', searchGraph('majoor'))[0]?.caption).toBe(
      'Close matches for “majoor”',
    );
  });
});

describe('when nothing matches', () => {
  it('says what was tried, and how a Latin query was read', () => {
    expect(noMatch('zzqx')).toBe(
      'Nothing called “zzqx”. Read as زقخ. Try Arabic (مجرور), a transliteration (majrur) or English (direct object).',
    );
    expect(noMatch('  mbtdx ')).toContain('Nothing called “mbtdx”. Read as مبتدخ.');
  });

  it('keeps its old words for a query that is not a transliteration', () => {
    const old = 'Try Arabic (مجرور), a transliteration (majrur) or English (direct object).';
    expect(noMatch('subject-less')).toBe(`Nothing called “subject-less”. ${old}`);
    expect(noMatch('xyz zz2')).toBe(`Nothing called “xyz zz2”. ${old}`);
    expect(noMatch('قفز')).toBe(`Nothing called “قفز”. ${old}`);
  });
});

describe('the question', () => {
  it('lists the other side: fillers for a role, roles for a filler', () => {
    expect(askKinds(term('role/majrur'))).toEqual(['cx', 'cat', 'class']);
    expect(askKinds(term('cat/jumla'))).toEqual(['role']);
    expect(askable(term('role/majrur'))).toBe(true);
  });

  it('a walk keeps it while it still fits, and drops it on the same side', () => {
    // From مجرور to مفعول به: still "Can جملة …?".
    expect(keptQuestion('role/maful_bih', 'cat/jumla')).toBe('cat/jumla');
    // From جملة to جملة فعلية, asked مفعول به: "Can جملة فعلية be a مفعول به?".
    expect(keptQuestion('cx/jumla_fiiliyya', 'role/maful_bih')).toBe('role/maful_bih');
    // From مجرور to جار ومجرور, asked جملة: both fillers, so it drops.
    expect(keptQuestion('cx/jar_majrur', 'cat/jumla')).toBeNull();
    expect(keptQuestion('cat/jumla', 'cat/jumla')).toBeNull();
    expect(keptQuestion('role/fail', null)).toBeNull();
  });
});

describe('the walk trail', () => {
  it('lives in history state beside the page’s own, and a bare address starts at the map', () => {
    expect(trailOf(null)).toEqual({ origin: { kind: 'map' }, trail: [] });
    const s = withTrail(
      { from: 'library' },
      { origin: { kind: 'construction', id: 'cx/idafa' }, trail: ['role/majrur'] },
    );
    expect(trailOf(s)).toEqual({
      origin: { kind: 'construction', id: 'cx/idafa' },
      trail: ['role/majrur'],
    });
    expect(baseState(s)).toEqual({ from: 'library' });
    expect(baseState(withTrail(null, { origin: { kind: 'map' }, trail: [] }))).toBeNull();
    expect(trailOf({ focus: { origin: { kind: 'focus', id: 'x' }, trail: [3] } })).toEqual({
      origin: { kind: 'map' },
      trail: [],
    });
  });

  it('shows the last three crumbs and folds the earlier ones', () => {
    expect(crumbsOf(['a', 'b'])).toEqual({
      folded: false,
      shown: [
        { id: 'a', index: 0 },
        { id: 'b', index: 1 },
      ],
    });
    const long = crumbsOf(['a', 'b', 'c', 'd', 'e']);
    expect(long.folded).toBe(true);
    expect(long.shown.map((c) => c.index)).toEqual([2, 3, 4]);
  });
});

describe('what the focus view has open', () => {
  it('starts folded; a toggle opens and closes in place', () => {
    const o = flipFocus(closedFocus(), 'cat', 'cat/jumla');
    expect(o.cats.has('cat/jumla')).toBe(true);
    expect(flipFocus(o, 'cat', 'cat/jumla').cats.size).toBe(0);
    expect(focusOpenKey(o)).not.toBe(focusOpenKey(closedFocus()));
  });

  it('keeps manual toggles if a reveal omits their sets or returns the all sentinel', () => {
    const open = flipFocus(flipFocus(closedFocus(), 'family', 'fam/umda'), 'class', 'class/ism');
    vi.spyOn(core, 'focusReveal').mockReturnValueOnce({ families: 'all' });
    const next = revealed('role/maful_bih', ['role/maful_bih', 'cat/jumla'], open);
    expect(isOpenIn(next, 'class', 'class/ism')).toBe(true);
    expect(isOpenIn(next, 'family', 'fam/umda')).toBe(true);
    expect(newlyOpened(open, next)).toBeUndefined();
  });

  it('opens what a lit path needs first, and says which toggle that was', () => {
    const closed = closedFocus();
    // From جملة, the path's role is folded into its family.
    const path = canFill('cat/jumla', 'role/maful_bih').paths[0] as string[];
    const open = revealed('cat/jumla', path, closed);
    expect([...open.families]).toEqual(['fam/fudla']);
    expect(newlyOpened(closed, open)).toBe('fam/fudla');
    // Nothing to open: the same object back (no new layout).
    const direct = canFill('role/maful_bih', 'cat/jumla').paths[0] as string[];
    expect(revealed('role/maful_bih', direct, closed)).toBe(closed);
    expect(revealed('role/majrur', [], closed)).toBe(closed);
  });
});

describe('nodes', () => {
  it('what a node stands for: its term, a duplicate’s term, a map reference’s construction', () => {
    expect(termOfNode({ key: 'role/majrur' })).toBe('role/majrur');
    expect(termOfNode({ key: 'via:cat/jumla', term: 'cat/jumla' })).toBe('cat/jumla');
    expect(termOfNode({ key: 'ref:cx/jar_majrur' })).toBe('cx/jar_majrur');
    expect(termOfNode({ key: 'fam/umda' })).toBeUndefined();
    expect(termOfNode({ key: 'any' })).toBeUndefined();
    expect(termOfNode({ key: 'empty:used', placeholder: true })).toBeUndefined();
  });

  it('a lit path: the centre, the path’s terms on its side, and the links between them', () => {
    const closed = closedFocus();
    const path = ['role/maful_bih', 'cat/jumla', 'cx/jumla_ismiyya_wasf'];
    const g = focusGraph('role/maful_bih', revealed('role/maful_bih', path, closed));
    const edges = g.edges.map((e) => ({ ...e, id: `${e.source}>${e.target}` }));
    const lit = litPath(g.nodes, edges, 'role/maful_bih', path);
    // The clause it is also used in (on the right) stays dim: the path runs left.
    expect(lit?.nodes).toEqual(
      new Set(['role/maful_bih', 'cat/jumla', 'ref:fills:cx/jumla_ismiyya_wasf']),
    );
    expect(lit?.edges).toEqual(
      new Set(['role/maful_bih>cat/jumla', 'cat/jumla>ref:fills:cx/jumla_ismiyya_wasf']),
    );
    expect(litPath(g.nodes, edges, 'role/maful_bih', [])).toBeNull();
    // The asked term wears the dashed ring where the path is.
    expect(askedNodes(g.nodes, 'role/maful_bih', 'cx/jumla_ismiyya_wasf')).toEqual(
      new Set(['ref:fills:cx/jumla_ismiyya_wasf']),
    );
  });

  it('lights a reversed step, but not a shortcut across the middle of the path', () => {
    const path = ['role/maful_bih', 'cat/jumla', 'cx/jumla_ismiyya'];
    const nodes = path.map((term, i) => ({
      id: String(i),
      term,
      side: i === 0 ? ('centre' as const) : ('fills' as const),
    }));
    const edges = [
      { id: 'back', source: '1', target: '0' },
      { id: 'skip', source: '0', target: '2' },
    ];
    expect(litPath(nodes, edges, 'role/maful_bih', path)?.edges).toEqual(new Set(['back']));
  });

  it('from a filler, the path lies on the right', () => {
    const path = canFill('cat/jumla', 'role/maful_bih').paths[0] as string[];
    const g = focusGraph('cat/jumla', revealed('cat/jumla', path, closedFocus()));
    const edges = g.edges.map((e) => ({ ...e, id: `${e.source}>${e.target}` }));
    const lit = litPath(g.nodes, edges, 'cat/jumla', path);
    expect(askedNodes(g.nodes, 'cat/jumla', null)).toEqual(new Set());
    expect(askedNodes(g.nodes, 'cat/jumla', 'role/maful_bih')).toEqual(new Set(['role/maful_bih']));
    expect(lit?.nodes).toEqual(new Set(['cat/jumla', 'role/maful_bih']));
    expect(lit?.edges).toEqual(new Set(['role/maful_bih>cat/jumla']));
  });
});
