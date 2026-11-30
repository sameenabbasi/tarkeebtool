import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import {
  type ElkEngine,
  type ElkNodeJson,
  fileLink,
  type Graph,
  type GraphView,
  grammarGraph,
  graphSvg,
  layoutGraph,
  overviewGraph,
  SARF_BANDS,
  sarfGraph,
  signLabel,
  viewFile,
  viewGraph,
  viewText,
} from '../src/index.ts';
import { abwab, classAncestry, registry } from '../src/registry/index.ts';
import { signsOf } from '../src/sarf/declension.ts';

const elk = new ELK();
const engine: ElkEngine = {
  layout: (g) => elk.layout(g as ElkNode) as unknown as Promise<ElkNodeJson>,
};

const views: GraphView[] = [
  { kind: 'map' },
  { kind: 'overview' },
  { kind: 'sarf' },
  ...registry.constructions.map((cx) => ({ kind: 'construction' as const, id: cx.id })),
];

const closed = { families: new Set<string>(), classes: new Set<string>() };

/** Every edge joins drawn nodes, and every group member is a drawn node. */
function consistent(g: Graph) {
  const ids = new Set(g.nodes.map((n) => n.id));
  for (const e of g.edges) {
    expect(ids, `${e.source} → ${e.target}`).toContain(e.source);
    expect(ids, `${e.source} → ${e.target}`).toContain(e.target);
  }
  for (const gr of g.groups) for (const m of gr.members) expect(ids).toContain(m);
}

describe('grammar graph model', () => {
  it.each(views.map((v) => [v.kind === 'construction' ? v.id : v.kind, v] as const))(
    '%s: ids are unique and edges join drawn nodes',
    (_, v) => {
      const g = viewGraph(v);
      const ids = g.nodes.map((n) => n.id);
      expect(new Set(ids).size).toBe(ids.length);
      consistent(g);
    },
  );

  it('the full map draws every construction, role, category and word class', () => {
    const ids = new Set(grammarGraph().nodes.map((n) => n.id));
    for (const t of [
      ...registry.constructions,
      ...registry.roles,
      ...registry.categories,
      ...registry.classes,
    ])
      expect(ids).toContain(t.id);
  });

  it('the overview draws constructions and categories, and labels every edge', () => {
    const g = overviewGraph();
    const ids = new Set(g.nodes.map((n) => n.id));
    for (const t of [...registry.constructions, ...registry.categories])
      expect(ids).toContain(t.id);
    expect(g.edges.every((e) => e.label)).toBe(true);
  });

  it('a slot keeps its role as key, so it can be matched with the map', () => {
    const map = new Set(grammarGraph().nodes.map((n) => n.key));
    for (const cx of registry.constructions) {
      const g = viewGraph({ kind: 'construction', id: cx.id });
      for (const n of g.nodes.filter((x) => x.id.startsWith('slot:'))) {
        expect(n.key).toBe(n.id.slice('slot:'.length));
        expect(map).toContain(n.key);
      }
    }
  });

  it('a construction that takes itself draws a stand-in, not itself twice', () => {
    const g = viewGraph({ kind: 'construction', id: 'cx/fiil_murakkab' });
    expect(g.nodes.filter((n) => n.id === 'cx/fiil_murakkab')).toHaveLength(1);
    expect(g.nodes.some((n) => n.id === 'ref:cx/fiil_murakkab')).toBe(true);
  });
});

describe('the folded map (the app)', () => {
  const g = grammarGraph(closed);

  it('folds each family into one node, with its role count', () => {
    consistent(g);
    expect(g.nodes.some((n) => n.kind === 'role')).toBe(false);
    for (const f of registry.families) {
      const n = g.nodes.find((x) => x.id === f.id);
      const roles = registry.roles.filter((r) => r.family === f.id).length;
      expect(n?.kind).toBe('family');
      expect(n?.sub).toBe(`${roles} ${roles === 1 ? 'role' : 'roles'}`);
      expect(n?.toggle).toEqual({ kind: 'family', id: f.id, open: false });
    }
    expect(g.groups.every((gr) => gr.kind === 'fills')).toBe(true);
  });

  it('draws each pair of nodes once', () => {
    const pairs = g.edges.map((e) => `${e.source} ${e.target}`);
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it('shows only the root word classes, each counting what it hides', () => {
    const classes = g.nodes.filter((n) => n.kind === 'class');
    const roots = registry.classes.filter((c) => !c.parent);
    expect(classes.map((n) => n.id).sort()).toEqual(roots.map((c) => c.id).sort());
    for (const r of roots) {
      const hidden = registry.classes.filter(
        (c) => c.id !== r.id && classAncestry(c.id).includes(r.id),
      );
      const n = classes.find((x) => x.id === r.id);
      if (hidden.length) expect(n?.sub).toBe(`+${hidden.length} subclasses`);
    }
  });

  it('opening one family shows its roles in their group and leaves the rest folded', () => {
    const fam = registry.families[0]?.id as string;
    const open = grammarGraph({ families: new Set([fam]), classes: new Set() });
    consistent(open);
    const members = registry.roles.filter((r) => r.family === fam).map((r) => r.id);
    const ids = new Set(open.nodes.map((n) => n.id));
    for (const m of members) expect(ids).toContain(m);
    expect(ids).not.toContain(fam);
    expect(open.groups.find((gr) => gr.id === fam)?.members.sort()).toEqual(members.sort());
    expect(open.nodes.filter((n) => n.kind === 'family')).toHaveLength(
      registry.families.length - 1,
    );
  });

  it('opening a root class shows its children, folding theirs', () => {
    const open = grammarGraph({ families: new Set(), classes: new Set(['class/ism']) });
    consistent(open);
    const ids = new Set(open.nodes.map((n) => n.id));
    for (const c of registry.classes.filter((x) => x.parent === 'class/ism'))
      expect(ids).toContain(c.id);
    expect(open.nodes.find((n) => n.id === 'class/ism')?.toggle?.open).toBe(true);
  });
});

describe('the Ṣarf view (docs/HANDOFF-sarf.md §7)', () => {
  const g = sarfGraph();
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const targets = (id: string) => g.edges.filter((e) => e.source === id).map((e) => e.target);

  it('draws three bands, top to bottom, and every node in one of them', () => {
    expect(g.groups.map((gr) => [gr.id, gr.kind])).toEqual(SARF_BANDS.map((b) => [b, 'band']));
    const members = g.groups.flatMap((gr) => gr.members);
    expect(members.sort()).toEqual(g.nodes.map((n) => n.id).sort());
    // Every edge stays inside its band (each band is laid out on its own).
    const band = new Map(g.groups.flatMap((gr) => gr.members.map((m) => [m, gr.id])));
    for (const e of g.edges) expect(band.get(e.source)).toBe(band.get(e.target));
  });

  it('فعل → simple and enhanced → the fifteen verb forms, in the course’s order', () => {
    const verbs = g.groups.find((gr) => gr.id === 'band:verbs')?.members ?? [];
    expect(verbs.filter((id) => id.startsWith('bab/'))).toEqual(abwab().map((b) => b.id));
    expect(targets('class/fiil')).toEqual(['branch:bab/mujarrad', 'branch:bab/mazid']);
    expect(targets('branch:bab/mujarrad')).toEqual(abwab('mujarrad').map((b) => b.id));
    expect(targets('branch:bab/mazid')).toEqual(abwab('mazid').map((b) => b.id));
    expect(byId.get('bab/a_u')).toMatchObject({ kind: 'bab', ar: '(ن) نَصَرَ يَنْصُرُ', bab: 'bab/a_u' });
    expect(byId.get('bab/form_4')?.ar).toBe('(IV) أَفْعَلَ يُفْعِلُ');
    expect(byId.get('branch:bab/mazid')?.sub).toBe('9 forms');
  });

  it('اسم → جامد / مصدر / مشتق → the classes of each kind, each opening its focus view', () => {
    expect(targets('class/ism')).toEqual([
      'branch:derivation/jamid',
      'branch:derivation/masdar',
      'branch:derivation/mushtaqq',
    ]);
    for (const c of registry.classes.filter((x) => x.derivation && x.parent === 'class/ism'))
      expect(targets(`branch:derivation/${c.derivation}`)).toContain(c.id);
    // A subclass of no kind of its own sits under its parent.
    expect(targets('class/masdar')).toContain('class/masdar_mimi');
    for (const n of g.nodes.filter((x) => x.kind === 'class')) {
      expect(n.key).toBe(n.id);
      expect(n.to).toEqual({ kind: 'focus', id: n.id });
    }
  });

  it('each declension class → its sign in each state, in the state’s colour', () => {
    for (const d of registry.declensions) {
      expect(byId.get(d.id)?.kind).toBe('decl');
      if (d.like) continue;
      const signs = g.nodes.filter((n) => n.id.startsWith(`${d.id}:`));
      expect(signs.map((n) => n.id.split(':')[1])).toEqual(
        (['rafa', 'nasb', 'jarr', 'jazm'] as const).filter((s) => d.signs?.[s]),
      );
      for (const n of signs) expect(n.kind).toBe('sign');
    }
    expect(byId.get('decl/muthanna:rafa')).toMatchObject({ ar: 'الألف', colour: 'raf' });
    expect(byId.get('decl/af_al_khamsa:jazm')).toMatchObject({ ar: 'حذف النون', colour: 'jazm' });
    expect(byId.get('decl/mamnu_min_sarf:jarr')?.ar).toBe(signLabel('fatha'));
    expect(byId.get('decl/mamnu_min_sarf:jarr')?.title).toContain(signLabel('kasra'));
  });

  it('an attached class joins the class whose signs it takes, dashed, and has none of its own', () => {
    for (const d of registry.declensions.filter((x) => x.like)) {
      expect(g.nodes.some((n) => n.id.startsWith(`${d.id}:`))).toBe(false);
      const e = g.edges.filter((x) => x.source === d.id);
      expect(e).toHaveLength(1);
      expect(e[0]).toMatchObject({ target: d.like, line: 'dashed' });
      expect(signsOf(d).signs).toEqual(registry.declensions.find((x) => x.id === d.like)?.signs);
    }
  });

  it('is a view: its title, legend and file', () => {
    expect(viewFile({ kind: 'sarf' })).toBe('sarf.svg');
    const t = viewText({ kind: 'sarf' });
    expect(t.legend).toBe('sarf');
    expect(t.subtitle[0]).toBe(
      '15 verb forms (6 simple, 9 enhanced) · 3 kinds of noun in 11 word classes · 13 declension classes',
    );
  });
});

describe('layout and SVG', () => {
  it.each([
    ['folded map', grammarGraph(closed)],
    ['a construction', viewGraph({ kind: 'construction', id: 'cx/jumla_ismiyya' })],
    ['the Ṣarf view', sarfGraph()],
  ] as const)('%s: ELK places every node and routes every edge', async (_, g) => {
    const lay = await layoutGraph(g, engine);
    expect(lay.nodes).toHaveLength(g.nodes.length);
    expect(lay.edges).toHaveLength(g.edges.length);
    for (const p of lay.nodes) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    for (const e of lay.edges) expect(e.points.length).toBeGreaterThanOrEqual(2);
    expect(lay.w).toBeGreaterThan(0);
  });

  it('the Ṣarf view keeps the course’s order: the verb forms top to bottom, each band apart', async () => {
    const lay = await layoutGraph(sarfGraph(), engine);
    const y = new Map(lay.nodes.map((p) => [p.node.id, p.y]));
    const forms = abwab().map((b) => y.get(b.id) as number);
    expect(forms).toEqual([...forms].sort((a, b) => a - b));
    const states = ['rafa', 'nasb', 'jarr'].map((s) => y.get(`decl/muthanna:${s}`) as number);
    expect(states).toEqual([...states].sort((a, b) => a - b));
    expect(lay.groups).toHaveLength(3);
    for (const a of lay.groups)
      for (const b of lay.groups) {
        if (a === b) continue;
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart, `${a.group.id} and ${b.group.id}`).toBe(true);
      }
  });

  it('writes the Ṣarf view with its legend', async () => {
    const view: GraphView = { kind: 'sarf' };
    const svg = graphSvg(view, await layoutGraph(viewGraph(view), engine), { link: fileLink });
    expect(svg).toContain('Word forms (ṣarf)');
    expect(svg).toContain('attached to: takes that class’s signs');
    expect(svg).toContain('<title>bab/a_u');
  });

  it('links between files are relative to where each file sits', () => {
    const cx: GraphView = { kind: 'construction', id: 'cx/idafa' };
    expect(fileLink(cx, { kind: 'map' })).toBe('constructions/idafa.svg');
    expect(fileLink({ kind: 'map' }, cx)).toBe('../grammar.svg');
    expect(fileLink({ kind: 'construction', id: 'cx/naat' }, cx)).toBe('naat.svg');
  });

  it('writes a standalone document with the given links and fonts', async () => {
    const view: GraphView = { kind: 'construction', id: 'cx/jumla_ismiyya' };
    const lay = await layoutGraph(viewGraph(view), engine);
    const svg = graphSvg(view, lay, {
      link: (to) => `https://example.test/${to.kind}`,
      fontCss: '@font-face{font-family:Amiri}',
    });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain('@font-face{font-family:Amiri}');
    expect(svg).toContain('href="https://example.test/overview"');
    expect(svg).toContain('Also allowed here');
  });
});
