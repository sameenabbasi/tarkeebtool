import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it, vi } from 'vitest';
import { caseColours, semantic } from '../src/colour/tokens.ts';
import * as uses from '../src/grammar-graph/uses.ts';
import {
  canFill,
  type ElkEngine,
  type ElkNodeJson,
  FOCUS_FOLD_PAST,
  fileLink,
  focusGraph,
  focusReveal,
  focusSummary,
  type Graph,
  grammarGraph,
  graphSvg,
  graphTermOf,
  graphTerms,
  layoutGraph,
  searchGraph,
  usesOf,
  viewFile,
  viewGraph,
  viewText,
} from '../src/index.ts';
import { classAncestry, registry, roleOf } from '../src/registry/index.ts';

const elk = new ELK();
const engine: ElkEngine = {
  layout: (g) => elk.layout(g as ElkNode) as unknown as Promise<ElkNodeJson>,
};

/** The focus view as the app opens it: every toggle closed. */
const closed = { families: new Set<string>(), cats: new Set<string>(), classes: new Set<string>() };
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe('what uses a term and what fills it (usesOf)', () => {
  it('مجرور is used only in جار ومجرور and filled by 4 kinds of filler', () => {
    const u = usesOf('role/majrur');
    expect(ids(u.usedIn)).toEqual(['cx/jar_majrur']);
    expect(ids(u.filledBy)).toEqual([
      'cat/ism',
      'class/damir_muttasil',
      'cat/masdar_muawwal',
      'cat/mahki',
    ]);
    // Conditional (an excluded word class): dashed, with the condition in words.
    expect(u.filledBy[0]).toMatchObject({ line: 'dashed', note: 'not a ضمير منفصل' });
    expect(graphTermOf('role/majrur')).toMatchObject({ ar: 'مجرور', usedIn: 1, takes: 4 });
    expect(focusSummary('role/majrur')).toBe(
      'Used in 1 construction · filled by 4 kinds of filler · case jarr · family المجرورات',
    );
  });

  it('a category is taken by the roles that accept it, and through its parent', () => {
    const u = usesOf('cat/mahki');
    const direct = u.usedIn.filter((l) => !l.via).map((l) => l.id);
    expect(direct).toEqual(expect.arrayContaining(['role/majrur', 'role/mubtada']));
    const viaIsm = u.usedIn.filter((l) => l.via === 'cat/ism');
    expect(viaIsm.length).toBeGreaterThan(30);
    // Each role once: the direct link wins over the one through the parent.
    expect(new Set(ids(u.usedIn)).size).toBe(u.usedIn.length);
    expect(ids(u.filledBy)).toEqual(['cx/hikaya']);
  });

  it('a construction is taken through its category; by_children fills whatever its parts fill', () => {
    const jm = usesOf('cx/jar_majrur');
    expect(jm.usedIn.some((l) => l.via === 'cat/shibh_jumla')).toBe(true);
    expect(ids(jm.filledBy)).toEqual(['role/harf_jarr', 'role/majrur']);
    // A role whose acceptance names only another construction does not take it.
    expect(ids(usesOf('cx/jumla_ismiyya').usedIn)).not.toContain('role/khabar_kada');
    expect(ids(usesOf('cx/murakkab_atfi').usedIn)).toEqual(['by_children']);
  });

  it('a word class: its subclasses, and its parent as "a kind of" (not counted)', () => {
    const u = usesOf('class/damir');
    expect(ids(u.filledBy.filter((l) => !l.parent)).sort()).toEqual(
      registry.classes
        .filter((c) => c.parent === 'class/damir')
        .map((c) => c.id)
        .sort(),
    );
    expect(u.filledBy.find((l) => l.parent)?.id).toBe('class/ism');
    expect(graphTermOf('class/damir')?.takes).toBe(u.filledBy.length - 1);
  });

  it('an attached pronoun reaches roles through its class ancestry', () => {
    const u = usesOf('class/damir_muttasil');
    // Directly, by name …
    expect(u.usedIn.find((l) => l.id === 'role/majrur')?.via).toBeUndefined();
    // … and through اسم's default category, unless the role excludes it or an ancestor of it.
    expect(u.usedIn.find((l) => l.id === 'role/matuf_alayh')?.via).toBe('cat/ism');
    expect(ids(u.usedIn)).not.toContain('role/mubtada'); // not a ضمير متصل
    expect(ids(u.usedIn)).not.toContain('role/hal'); // not a ضمير
    const a = canFill('class/damir_muttasil', 'role/matuf_alayh');
    expect(a.verdict).toBe('yes');
    expect(a.paths[0]).toEqual([
      'role/matuf_alayh',
      'cat/ism',
      'class/ism',
      'class/damir',
      'class/damir_muttasil',
    ]);
    expect(canFill('class/damir_muttasil', 'role/hal')).toMatchObject({
      verdict: 'no',
      body: 'A pronoun is not a hal.',
    });
    // A role that names an ancestor class takes its subclasses.
    expect(canFill('class/harf_jarr', 'role/harf_talil').paths[0]).toEqual([
      'role/harf_talil',
      'class/harf',
      'class/harf_jarr',
    ]);
  });
});

describe('"Can X be a Y?" (canFill)', () => {
  it('جملة can be a مفعول به: yes, with the registry note, in either order', () => {
    const a = canFill('cat/jumla', 'role/maful_bih');
    expect(a.verdict).toBe('yes');
    expect(a.head).toBe('Yes. مفعول به takes جملة (any of 20 clause constructions).');
    expect(a.note).toMatch(/^Registry note: maqul al-qawl/);
    expect(a.paths).toEqual([['role/maful_bih', 'cat/jumla']]);
    expect(canFill('role/maful_bih', 'cat/jumla')).toEqual(a);
  });

  it('جملة can’t be a مجرور: no, with what مجرور is filled by', () => {
    expect(canFill('cat/jumla', 'role/majrur')).toEqual({
      verdict: 'no',
      role: 'role/majrur',
      filler: 'cat/jumla',
      paths: [],
      head: "No. جملة can't be a مجرور.",
      body: 'مجرور is filled by مفرد / اسم، ضمير متصل، مصدر مؤول or محكي.',
      note: '',
    });
  });

  it('an independent pronoun can’t be a مجرور: no, with the reason', () => {
    expect(canFill('class/damir_munfasil', 'role/majrur')).toMatchObject({
      verdict: 'no',
      head: "No. ضمير منفصل can't be a مجرور.",
      body: 'An independent pronoun cannot stand here; the attached form is used.',
    });
    // اسم can, but not as the excluded subclass.
    expect(canFill('class/ism', 'role/majrur')).toMatchObject({
      verdict: 'yes',
      body: 'But not a ضمير منفصل: an independent pronoun cannot stand here; the attached form is used.',
    });
  });

  it('a by_children construction gives "some": its parts decide', () => {
    const a = canFill('cx/murakkab_atfi', 'role/maful_bih');
    expect(a.verdict).toBe('some');
    expect(a.head).toMatch(/^When its parts can: .+ fills whatever its parts fill\.$/);
  });

  it('a condition the registry can’t check here says "Only when"; one it can, decides', () => {
    expect(canFill('cat/jumla', 'role/khabar_kada')).toMatchObject({
      verdict: 'only',
      head: 'Only when it is a جملة فعلية, and its head is a فعل مضارع.',
      body: 'Then خبر كاد takes جملة.',
    });
    expect(canFill('cx/jumla_ismiyya', 'role/khabar_kada')).toMatchObject({
      verdict: 'no',
      body: 'Only a جملة فعلية.',
    });
  });

  it('two roles, or two fillers, have no answer', () => {
    expect(canFill('role/fail', 'role/majrur').verdict).toBe('n/a');
    expect(canFill('cat/jumla', 'cat/ism').verdict).toBe('n/a');
    expect(canFill('cat/jumla', 'role/nothing').verdict).toBe('n/a');
  });
});

describe('searching the map (searchGraph)', () => {
  it('forgives vowels: majoor finds مجرور, mafool bihi finds مفعول به', () => {
    expect(searchGraph('majoor')[0]?.term.id).toBe('role/majrur');
    expect(searchGraph('majoor')[0]?.tier).toBe('close');
    expect(searchGraph('mafool bihi')[0]?.term.id).toBe('role/maful_bih');
  });

  it('finds every kind, Arabic and English, and can keep to some kinds', () => {
    expect(searchGraph('جملة')[0]?.term.id).toBe('cat/jumla');
    expect(searchGraph('direct object')[0]?.term.id).toBe('role/maful_bih');
    expect(searchGraph('مجرور')[0]?.term.id).toBe('role/majrur'); // the registry's own label is اسم مجرور
    const fillers = searchGraph('jumla', ['cat', 'cx', 'class']);
    expect(fillers.length).toBeGreaterThan(0);
    expect(fillers.every((h) => h.term.kind !== 'role')).toBe(true);
    expect(searchGraph('   ')).toEqual([]);
  });

  it('counts 113 roles, 39 constructions, 7 categories and 81 word classes: 240 terms', () => {
    const t = graphTerms();
    const n = (k: string) => t.filter((x) => x.kind === k).length;
    expect([n('role'), n('cx'), n('cat'), n('class'), t.length]).toEqual([113, 39, 7, 81, 240]);
    expect(t).toBe(graphTerms()); // memoised
  });
});

/** Every edge joins drawn nodes, every group member is drawn, ids are unique. */
function consistent(g: Graph) {
  const all = g.nodes.map((n) => n.id);
  expect(new Set(all).size).toBe(all.length);
  const drawn = new Set(all);
  for (const e of g.edges) {
    expect(drawn, `${e.source} → ${e.target}`).toContain(e.source);
    expect(drawn, `${e.source} → ${e.target}`).toContain(e.target);
  }
  for (const gr of g.groups) for (const m of gr.members) expect(drawn).toContain(m);
}

describe('the focus view (focusGraph)', () => {
  const mapKeys = new Set(grammarGraph().nodes.map((n) => n.key));

  it.each([
    ['closed', closed],
    ['open', {}],
  ] as const)('every term (%s): consistent, every node on a side, keys are term ids', (_, open) => {
    for (const t of graphTerms()) {
      const g = focusGraph(t.id, open);
      consistent(g);
      expect(g.direction).toBe('LEFT');
      expect(g.nodes.filter((n) => n.side === 'centre').map((n) => n.id)).toEqual([t.id]);
      for (const n of g.nodes) {
        expect(n.side, `${t.id}: ${n.id}`).toBeDefined();
        // A node standing for a term has its key (the map's), unless it is a duplicate or "via".
        if (n.term && !/^(ref|via):/.test(n.id)) {
          expect(n.key).toBe(n.term);
          expect(mapKeys).toContain(n.key);
        }
      }
    }
  });

  it('folds right-side roles into families past 8; an open family is a group', () => {
    const g = focusGraph('cat/ism', closed);
    const used = g.nodes.filter((n) => n.side === 'used');
    expect(usesOf('cat/ism').usedIn.length).toBeGreaterThan(FOCUS_FOLD_PAST);
    expect(used.some((n) => n.kind === 'role')).toBe(false);
    const fam = used.find((n) => n.kind === 'family');
    expect(fam?.toggle).toMatchObject({ kind: 'family', open: false });
    const open = focusGraph('cat/ism', { ...closed, families: new Set([fam?.id as string]) });
    consistent(open);
    const group = open.groups.find((gr) => gr.id === fam?.id);
    expect(group?.members.length).toBeGreaterThan(0);
    for (const m of group?.members ?? []) expect(roleOf(m)?.family).toBe(fam?.id);
    // Up to 8 roles are drawn as themselves.
    const few = focusGraph('class/damir_muttasil', closed);
    expect(few.nodes.filter((n) => n.side === 'used' && n.kind === 'role')).toHaveLength(8);
    expect(few.nodes.find((n) => n.id === 'via:cat/ism')).toMatchObject({
      dashed: true,
      term: 'cat/ism',
      side: 'used',
    });
  });

  it('a category on the left is a closed toggle showing its count, opened in place', () => {
    const g = focusGraph('role/maful_bih', closed);
    const jumla = g.nodes.find((n) => n.id === 'cat/jumla');
    expect(jumla).toMatchObject({ ar: 'جملة', sub: '20 clauses', side: 'fills' });
    expect(jumla?.toggle).toEqual({ kind: 'cat', id: 'cat/jumla', open: false });
    expect(usesOf('role/maful_bih').filledBy.find((l) => l.id === 'cat/jumla')?.count).toBe(20);
    const open = focusGraph('role/maful_bih', { ...closed, cats: new Set(['cat/jumla']) });
    consistent(open);
    const clauses = registry.constructions.filter((c) => c.category === 'cat/jumla');
    // Those it is also used in (on the right) come back on the left as duplicates.
    for (const c of clauses)
      expect(open.nodes.some((n) => n.term === c.id && n.side === 'fills')).toBe(true);
    expect(open.nodes.find((n) => n.id === 'ref:fills:cx/jumla_fiiliyya')?.side).toBe('fills');
  });

  it('word classes fold as on the map', () => {
    const g = focusGraph('class/ism', closed);
    const damir = g.nodes.find((n) => n.id === 'class/damir');
    const below = registry.classes.filter(
      (c) => c.id !== 'class/damir' && classAncestry(c.id).includes('class/damir'),
    );
    expect(damir?.sub).toBe(`+${below.length} subclasses`);
    expect(damir?.toggle).toEqual({ kind: 'class', id: 'class/damir', open: false });
    const open = focusGraph('class/ism', { ...closed, classes: new Set(['class/damir']) });
    for (const c of below.filter((x) => x.parent === 'class/damir'))
      expect(open.nodes.some((n) => n.id === c.id)).toBe(true);
    // A word class's parent is on the left, "a kind of".
    expect(focusGraph('class/damir', closed).nodes.find((n) => n.id === 'class/ism')).toMatchObject(
      { side: 'fills', sub: 'a kind of' },
    );
  });

  it('a term on both sides is drawn twice, the second as a distinct duplicate', () => {
    // فعل مركب's فعل slot accepts فعل مركب itself: the role takes it and is one of its slots.
    const g = focusGraph('cx/fiil_murakkab', closed);
    expect(g.nodes.find((n) => n.id === 'role/fiil')?.side).toBe('used');
    expect(g.nodes.find((n) => n.id === 'ref:fills:role/fiil')).toMatchObject({
      key: 'ref:fills:role/fiil',
      term: 'role/fiil',
    });
  });

  it('an empty side shows one dashed placeholder that can’t be clicked', () => {
    const g = focusGraph('cx/nass', closed);
    const empty = g.nodes.filter((n) => n.placeholder);
    expect(empty).toEqual([
      expect.objectContaining({ side: 'used', en: 'Used in no construction', dashed: true }),
    ]);
    expect(empty[0]?.term).toBeUndefined();
    expect(g.edges.filter((e) => e.hidden)).toHaveLength(1);
  });

  it('focusReveal opens what a lit path needs, and nothing else', () => {
    const a = canFill('cat/jumla', 'role/maful_bih');
    // From the role: the path is all drawn already.
    expect(focusReveal('role/maful_bih', a.paths[0] as string[], closed)).toEqual(closed);
    // From the category: the role is folded into its family.
    const r = focusReveal('cat/jumla', a.paths[0] as string[], closed);
    expect([...(r.families as Set<string>)]).toEqual(['fam/fudla']);
    expect(r.cats).toEqual(new Set());
    // Down a category and the word-class tree.
    const p = ['role/matuf_alayh', 'cat/ism', 'class/ism', 'class/damir', 'class/damir_muttasil'];
    const deep = focusReveal('role/matuf_alayh', p, closed);
    expect(deep.cats).toEqual(new Set(['cat/ism']));
    expect(deep.classes).toEqual(new Set(['class/ism', 'class/damir']));
    const drawn = new Set(focusGraph('role/matuf_alayh', deep).nodes.map((n) => n.term));
    for (const t of p) expect(drawn).toContain(t);
    // A path term drawn only on the other side still opens the toggle on the path's side:
    // مفعول به is used in this clause (right) and takes it through جملة (left).
    const wasf = ['role/maful_bih', 'cat/jumla', 'cx/jumla_ismiyya_wasf'];
    const both = focusReveal('role/maful_bih', wasf, closed);
    expect(both.cats).toEqual(new Set(['cat/jumla']));
    expect(
      focusGraph('role/maful_bih', both).nodes.some(
        (n) => n.term === 'cx/jumla_ismiyya_wasf' && n.side === 'fills',
      ),
    ).toBe(true);
  });

  it('is a view: its graph, title, file and links', async () => {
    const view = { kind: 'focus', id: 'role/majrur' } as const;
    expect(viewGraph(view, closed).nodes).toHaveLength(focusGraph(view.id, closed).nodes.length);
    expect(viewText(view)).toMatchObject({
      title: 'مجرور — object of a preposition',
      subtitle: [focusSummary(view.id), graphTermOf(view.id)?.definition].filter(Boolean),
      legend: null,
    });
    expect(viewText({ kind: 'focus', id: 'cx/jar_majrur' }).links.at(-1)).toEqual([
      'Its diagram',
      { kind: 'construction', id: 'cx/jar_majrur' },
    ]);
    expect(viewFile(view)).toBe('focus/role-majrur.svg');
    expect(fileLink({ kind: 'map' }, view)).toBe('../grammar.svg');
    expect(fileLink({ kind: 'construction', id: 'cx/jar_majrur' }, view)).toBe(
      '../constructions/jar_majrur.svg',
    );
    expect(fileLink({ kind: 'focus', id: 'cat/jumla' }, view)).toBe('cat-jumla.svg');
    expect(() => viewText({ kind: 'focus', id: 'role/nothing' })).toThrow();

    const lay = await layoutGraph(viewGraph(view, closed), engine);
    expect(lay.nodes).toHaveLength(viewGraph(view, closed).nodes.length);
    const svg = graphSvg(view, lay, { link: fileLink });
    expect(svg).toContain('مجرور — object of a preposition');
    expect(svg).toContain('href="../constructions/jar_majrur.svg"');
  });

  it('ELK lays out a big focus view, used in on the right and filled by on the left', async () => {
    const g = focusGraph('cat/ism', closed);
    const lay = await layoutGraph(g, engine);
    const x = (side: string) => lay.nodes.filter((p) => p.node.side === side).map((p) => p.x);
    const centre = x('centre')[0] as number;
    expect(Math.min(...x('used'))).toBeGreaterThan(centre);
    expect(Math.max(...x('fills'))).toBeLessThan(centre);
  });
});

describe('answers and focus headings', () => {
  it('distinguishes a direct, school-specific construction from one reached via a category', () => {
    expect(canFill('role/fiil', 'cx/fiil_murakkab')).toMatchObject({
      verdict: 'only',
      paths: [['role/fiil', 'cx/fiil_murakkab']],
      head: 'Only when the analysis follows Indo-Pakistani tarkib practice.',
    });
    expect(canFill('role/khabar_kada', 'cx/jumla_fiiliyya')).toMatchObject({
      paths: [['role/khabar_kada', 'cat/jumla', 'cx/jumla_fiiliyya']],
      head: 'Only when its head is a فعل مضارع.',
    });
    expect(canFill('role/majrur', 'cx/nass').verdict).toBe('no');
  });

  it('names the subclass that qualifies, or the only alternative on a rejection', () => {
    expect(canFill('role/harf_jarr', 'class/harf')).toMatchObject({
      verdict: 'some',
      paths: [['role/harf_jarr', 'class/harf_jarr']],
      head: 'Some kinds of حرف can: حرف جر.',
    });
    expect(canFill('role/harf_jarr', 'cat/ism')).toMatchObject({
      verdict: 'no',
      body: 'حرف جر is filled by حرف جر.',
    });
  });

  it('mentions an excluded class on the category, but not on an unrelated subclass', () => {
    expect(canFill('role/majrur', 'cat/ism').body).toContain('But not a ضمير منفصل');
    expect(canFill('role/majrur', 'class/masdar')).toMatchObject({ verdict: 'yes', body: '' });
  });

  it.each([
    ['role/harf_zaid', 'Used in 1 construction and any construction'],
    ['role/harf_istidrak', 'Used in any clause · filled by 1 kind of filler · no case'],
    ['cx/nass', 'Taken by no role · made of 7 roles · text'],
    ['cx/murakkab_atfi', 'fills whatever its parts fill · made of 3 roles · phrase'],
    ['cat/ism', 'filled by 11 constructions, 1 subcategory and 2 word classes'],
    ['cat/mahki', 'filled by 1 construction · a kind of مفرد / اسم'],
    ['class/ism', '23 subclasses · fills مفرد / اسم'],
    ['class/damir_muttasil', 'fills مفرد / اسم · a kind of ضمير'],
  ])('%s: summarises the links appropriate to its kind', (id, words) => {
    expect(focusSummary(id)).toContain(words);
  });

  it('colours the construction’s slot by case, not the fillers it accepts', () => {
    const { edges } = focusGraph('cx/jar_majrur');
    expect(edges.find((e) => e.target === 'role/majrur')?.colour).toBe(caseColours.jarr.edge);
    const role = focusGraph('role/majrur', closed);
    expect(role.edges.find((e) => e.target === 'cat/ism')?.colour).toBe(semantic.linkNeutral);
  });

  it('labels the parts stand-in with the same explanation as the link and heading', () => {
    const id = 'cx/murakkab_atfi';
    const g = focusGraph(id);
    const title = 'fills whatever its parts fill';
    expect(g.nodes.find((n) => n.id === 'by_children')?.title).toBe(title);
    expect(g.edges.find((e) => e.source === 'by_children')?.title).toBe(title);
    expect(focusSummary(id)).toContain(title);
  });

  it('includes the registry definition under the summary when available', () => {
    const id = 'role/mubtada';
    expect(viewText({ kind: 'focus', id }).subtitle).toEqual([
      focusSummary(id),
      expect.stringContaining('Nominal at the head of a nominal predication'),
    ]);
  });

  it('does not open unrelated toggles when a role is represented only by a via node', () => {
    const path = [
      'role/matuf_alayh',
      'cat/ism',
      'class/ism',
      'class/damir',
      'class/damir_muttasil',
    ];
    expect(focusReveal('class/damir_muttasil', path, closed)).toEqual(closed);
  });

  it('keeps the link target readable if the search index lacks its display name', () => {
    const lookup = uses.graphTermOf;
    const search = vi
      .spyOn(uses, 'graphTermOf')
      .mockImplementation((id) => (id === 'class/damir' ? undefined : lookup(id)));
    try {
      const g = focusGraph('class/damir_muttasil');
      expect(g.edges.find((e) => e.target === 'class/damir')?.title).toBe(
        'ضمير متصل is a kind of class/damir',
      );
    } finally {
      search.mockRestore();
    }
  });

  it('has no links or heading for an unknown term and refuses to draw it', () => {
    const id = 'role/missing';
    expect(usesOf(id)).toEqual({ usedIn: [], filledBy: [] });
    expect(focusSummary(id)).toBe('');
    expect(viewFile({ kind: 'focus', id })).toBe('focus/term-missing.svg');
    expect(() => focusGraph(id)).toThrow(`Unknown term: ${id}`);
  });
});
