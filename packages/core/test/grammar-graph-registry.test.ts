import { describe, expect, it, vi } from 'vitest';
import {
  canFill,
  constructionGraph,
  fileLink,
  focusGraph,
  focusSummary,
  fromElk,
  grammarGraph,
  graphSvg,
  overviewGraph,
  registryLabel,
  sarfGraph,
  toElk,
  usesOf,
  viewGraph,
} from '../src/grammar-graph/index.ts';
import { familyNode } from '../src/grammar-graph/model.ts';
import { attributeOf, type Construction, type Role, registry } from '../src/registry/index.ts';

// A small draft vocabulary exercises the graph's input contract without changing the
// compiled book. Keep the real lookups, reverse index, content models and school labels.
vi.mock('../src/registry/registry.json', async (importOriginal) => {
  const { default: book } = await importOriginal<{ default: typeof registry }>();
  const base: Role = {
    id: 'role/open',
    ar: 'مفتوح',
    parents: [],
    family: 'fam/draft',
    case: 'none',
  };
  const roles: Role[] = [
    base,
    {
      ...base,
      id: 'role/nominal',
      ar: 'اسمي',
      accepts: [
        {
          cat: 'cat/ism',
          requires: [{ pred: 'pred/not', of: { pred: 'pred/filler_class', class: 'class/damir' } }],
        },
        { cat: 'cat/empty' },
      ],
    },
    {
      ...base,
      id: 'role/conditional',
      ar: 'مشروط',
      accepts: [
        {
          cat: 'cat/jumla',
          schools: ['school/local'],
          requires: [
            {
              pred: 'pred/all',
              of: [
                { pred: 'pred/filler_class', class: 'class/ism' },
                {
                  pred: 'pred/not',
                  of: { pred: 'pred/filler_has_child_role', role: 'role/nominal' },
                },
                { pred: 'pred/not', of: { pred: 'pred/filler_head_class', class: 'class/harf' } },
              ],
            },
            { pred: 'pred/filler_facet', facet: 'facet/polarity', value: 'unlisted' },
            { pred: 'pred/local_rule' },
          ],
        },
        {
          cat: 'cat/jumla',
          requires: [
            { pred: 'pred/filler_contains_relation', rel: 'rel/raabit', to: 'role/nominal' },
          ],
        },
      ],
    },
    { ...base, id: 'role/unresolved', accepts: [{ class: 'class/missing' }, { cx: 'cx/missing' }] },
    { ...base, id: 'role/bare', accepts: [{ class: 'class/bare' }] },
    ...Array.from({ length: 9 }, (_, i) => ({
      ...base,
      id: `role/group_${i}`,
      family: 'fam/unlisted',
      accepts: [{ cat: 'cat/group' }],
    })),
    {
      ...base,
      id: 'role/relation',
      accepts: [
        {
          class: 'class/ism',
          requires: [{ pred: 'pred/filler_contains_relation', rel: 'rel/raabit' }],
        },
      ],
    },
  ];
  const draft: Construction = {
    id: 'cx/draft',
    ar: 'تركيب',
    kind: 'phrase',
    category: 'cat/group',
    head: null,
    order: 'free',
    origin: 'E',
    content: 'open, unknown, bare, nominal{1,3}',
  };
  return {
    default: {
      ...book,
      name: undefined,
      roles,
      families: [{ id: 'fam/draft', ar: 'أدوار' }],
      constructions: [draft],
      categories: [
        ...book.categories,
        { id: 'cat/empty', ar: 'فارغ' },
        { id: 'cat/group', ar: 'مجموعة' },
      ],
      classes: [
        ...book.classes,
        { id: 'class/bare', ar: 'كلمة' },
        { id: 'class/derived', ar: 'مشتق', parent: 'class/masdar', derivation: 'mushtaqq' },
      ],
      attributes: book.attributes.map((a) =>
        a.id === 'attr/derivation'
          ? { ...a, values: [...(a.values ?? []), { id: 'unused', ar: 'غير مستعمل' }] }
          : a,
      ),
      abwab: book.abwab.filter((b) => b.kind === 'mujarrad'),
    },
  };
});

describe('the map with a draft registry', () => {
  const view = { kind: 'construction', id: 'cx/draft' } as const;

  it('omits unknown slots but keeps bounded and unfilled slots', () => {
    const g = viewGraph(view);
    expect(g.nodes.filter((n) => n.kind === 'role').map((n) => [n.key, n.sub])).toEqual([
      ['role/nominal', '1 to 3'],
      ['role/bare', 'required'],
      ['role/open', 'required'],
    ]);
    expect(usesOf(view.id).filledBy.map((l) => l.id)).toEqual([
      'role/open',
      'role/bare',
      'role/nominal',
    ]);
    // No default for a bare word class: it can appear in a slot but not as a category.
    expect(g.nodes.some((n) => n.id === 'class/bare')).toBe(true);
    expect(overviewGraph().edges.map((e) => e.target)).toEqual(['cat/ism', 'cat/empty']);
  });

  it('never invents nodes or links for unresolved acceptance targets, even a self reference', () => {
    const map = grammarGraph();
    expect(
      map.edges.filter((e) => e.source === 'role/unresolved' || e.target === 'role/unknown'),
    ).toEqual([]);
    expect(usesOf('role/unresolved').filledBy).toEqual([]);
    const g = constructionGraph({
      id: 'cx/missing',
      ar: 'مسودة',
      kind: 'phrase',
      category: null,
      head: null,
      order: 'free',
      origin: 'E',
      content: 'unresolved',
    });
    expect(g.nodes.map((n) => n.id)).toEqual(['cx/missing', 'slot:role/unresolved']);
    expect(g.edges).toHaveLength(1);
  });

  it('does not offer an empty category as an expandable toggle', () => {
    expect(focusSummary('cat/empty')).toBe('Taken by 1 role · takes nothing');
    const n = focusGraph('role/nominal').nodes.find((n) => n.id === 'cat/empty');
    expect(n?.ar).toBe('فارغ');
    expect(n?.toggle).toBeUndefined();
  });

  it('keeps the count and tooltip on a family with no Arabic heading', () => {
    const roles = registry.roles.filter((r) => r.family === 'fam/draft');
    expect(familyNode({ id: 'fam/draft' }, roles)).toMatchObject({
      ar: '',
      sub: `${roles.length} roles`,
      title: expect.stringContaining('اسمي'),
    });
  });

  it('folds even an unlisted family under its id and uses the category slug without a translation', () => {
    const g = focusGraph('cat/group', { families: new Set() });
    expect(g.nodes).toContainEqual(
      expect.objectContaining({ kind: 'family', ar: 'fam/unlisted', sub: '9 roles' }),
    );
    expect(focusGraph(view.id).nodes).toContainEqual(
      expect.objectContaining({ ar: 'مجموعة', en: 'via group', sub: '9 roles' }),
    );
  });

  it('keeps the relation name when the target has not been specified', () => {
    expect(usesOf('role/relation').filledBy[0]?.note).toContain('(الرابط)');
  });

  it('uses the standard registry name and leaves out absent translations and the empty footer', () => {
    expect(registryLabel()).toBe(`tarkib-registry v${registry.version}`);
    const map = grammarGraph();
    const input = toElk(map);
    const svg = graphSvg({ kind: 'map' }, fromElk(map, input, input.root), { link: fileLink });
    expect(svg).toContain('>أدوار</text>');
    expect(svg).not.toContain('>undefined</text>');
    const graph = viewGraph(view);
    const elk = toElk(graph);
    expect(graphSvg(view, fromElk(graph, elk, elk.root), { link: fileLink })).not.toContain(
      'Also allowed here',
    );
  });

  it('reports an exclusion without an editorial note and removes the role from reverse links', () => {
    expect(canFill('role/nominal', 'cat/ism').body).toBe('But not a ضمير.');
    expect(canFill('role/nominal', 'class/damir_muttasil')).toMatchObject({
      verdict: 'no',
      body: 'Not a ضمير.',
    });
    expect(usesOf('class/damir_muttasil').usedIn.map((l) => l.id)).not.toContain('role/nominal');
  });

  it('merges alternatives under one target, retaining both sets of conditions in order', () => {
    const first =
      'the analysis follows local; a اسم, and not: it has a اسمي, and not its head is a حرف; it is unlisted; local rule';
    const note = `${first} | it links back to اسمي (الرابط)`;
    expect(usesOf('role/conditional').filledBy).toEqual([
      { id: 'cat/jumla', line: 'dashed', note, count: 0 },
    ]);
    expect(usesOf('cat/jumla').usedIn).toEqual([{ id: 'role/conditional', line: 'dashed', note }]);
    expect(canFill('role/conditional', 'class/bare').body).toBe('مشروط is filled by جملة.');
  });

  it('omits unused ṣarf branches and groups a subclass by its own kind when it differs', () => {
    const g = sarfGraph();
    const ids = g.nodes.map((n) => n.id);
    expect(ids).not.toContain('branch:bab/mazid');
    expect(ids).not.toContain('branch:derivation/unused');
    expect(g.edges.filter((e) => e.target === 'class/derived').map((e) => e.source)).toEqual([
      'branch:derivation/mushtaqq',
    ]);
  });

  it('keeps the noun root if the derivation vocabulary is absent', () => {
    const attr = attributeOf('attr/derivation');
    if (!attr) throw new Error('Missing derivation attribute');
    const values = attr.values;
    try {
      delete attr.values;
      expect(sarfGraph().groups.find((g) => g.id === 'band:nouns')?.members).toEqual(['class/ism']);
    } finally {
      attr.values = values;
    }
  });
});
