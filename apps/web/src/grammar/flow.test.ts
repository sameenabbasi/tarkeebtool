import {
  type ElkEngine,
  type ElkNodeJson,
  focusGraph,
  grammarGraph,
  layoutGraph,
  viewGraph,
} from '@tarkeeb/core';
import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import {
  type Change,
  columnCaptions,
  edgesFrame,
  type Flow,
  fadeInFrame,
  fadeOutFrame,
  fitsOn,
  holdPoint,
  MARKERS,
  moveFrame,
  neighbourhoods,
  onScreen,
  resized,
  shifted,
  startFrame,
  toFlow,
} from './flow.ts';

const elk = new ELK();
const engine: ElkEngine = {
  layout: (g) => elk.layout(g as ElkNode) as unknown as Promise<ElkNodeJson>,
};
const none = { families: new Set<string>(), classes: new Set<string>() };
const umdaOpen = { families: new Set(['fam/umda']), classes: new Set<string>() };

const folded = toFlow(await layoutGraph(grammarGraph(none), engine));
const opened = toFlow(await layoutGraph(grammarGraph(umdaOpen), engine));
const ismiyya = toFlow(
  await layoutGraph(viewGraph({ kind: 'construction', id: 'cx/jumla_ismiyya' }), engine),
);
const shut = { families: new Set<string>(), classes: new Set<string>(), cats: new Set<string>() };
const majrur = toFlow(await layoutGraph(focusGraph('role/majrur', shut), engine));
// نص is used in nothing: its right side is a placeholder, placed by a hidden edge.
const nass = toFlow(await layoutGraph(focusGraph('cx/nass', shut), engine));
const sarf = toFlow(await layoutGraph(viewGraph({ kind: 'sarf' }), engine));

const byId = (f: Flow | { nodes: Flow['nodes'] }, id: string) => f.nodes.find((n) => n.id === id);

describe('toFlow', () => {
  it('names nodes by key, so a slot is its role and matches the map', () => {
    expect(byId(ismiyya, 'role/mubtada')?.type).toBe('gnode');
    expect(ismiyya.nodes.some((n) => n.id.startsWith('slot:'))).toBe(false);
    for (const e of ismiyya.edges) {
      expect(byId(ismiyya, e.source)).toBeDefined();
      expect(byId(ismiyya, e.target)).toBeDefined();
    }
  });

  it('draws groups underneath, and every node at the size core laid out', () => {
    const groups = folded.nodes.filter((n) => n.type === 'ggroup');
    expect(groups.length).toBeGreaterThan(0);
    for (const g of groups) expect(g.zIndex).toBe(-1);
    for (const n of folded.nodes) expect(n.width && n.height).toBeTruthy();
  });

  it('gives each edge a unique id and a token colour with a defined arrowhead', () => {
    const ids = opened.edges.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const defined = new Set(MARKERS.map(([id]) => id));
    for (const e of opened.edges) {
      expect(e.data?.colour).toMatch(/^var\(--/);
      expect(defined).toContain(e.data?.marker);
    }
  });

  it('keeps parallel links distinct, retaining endpoints and colours without a mapping', () => {
    const edge = { source: 'from', target: 'to', line: 'solid' as const, colour: '#123456' };
    const link = {
      edge,
      points: [
        { x: 30, y: 10 },
        { x: 10, y: 10 },
      ],
    };
    const flow = toFlow({ w: 40, h: 20, groups: [], nodes: [], edges: [link, link] });
    expect(flow.edges.map((e) => e.id)).toEqual(['from>to', 'from>to#1']);
    expect(flow.edges[1]).toMatchObject({
      source: 'from',
      target: 'to',
      data: { colour: '#123456' },
    });
  });

  it('a folded family and its open box are one node (it grows from the chip)', () => {
    expect(byId(folded, 'fam/umda')?.type).toBe('gnode');
    expect(byId(opened, 'fam/umda')?.type).toBe('ggroup');
  });
});

describe('a focus view', () => {
  it('never draws the edge that only places a placeholder', () => {
    expect(byId(nass, 'empty:used')?.type).toBe('gnode');
    expect(nass.edges.some((e) => e.source === 'empty:used' || e.target === 'empty:used')).toBe(
      false,
    );
  });

  it('captions each column above its nodes: USED IN on the right, FILLED BY on the left', () => {
    const caps = columnCaptions(majrur);
    const used = caps.find((c) => c.side === 'used');
    const fills = caps.find((c) => c.side === 'fills');
    expect([used?.text, fills?.text]).toEqual(['Used in', 'Filled by']);
    expect(used?.x).toBeGreaterThan(fills?.x ?? Infinity);
    const jar = byId(majrur, 'cx/jar_majrur');
    expect(used?.y).toBeLessThanOrEqual(jar?.position.y ?? -Infinity);
    // The map has no sides, so no captions.
    expect(columnCaptions(folded)).toEqual([]);
  });

  it('a crossfade: the old view fades where it is, then the new one fades in where it is', () => {
    const out = fadeOutFrame(folded);
    expect(out.phase).toBe('leaving');
    expect(out.nodes.every((n) => n.className?.includes('m-graph-exit'))).toBe(true);
    expect(out.ghost).toBe(folded.edges);
    const inn = fadeInFrame(majrur);
    expect(inn.phase).toBe('fading');
    expect(inn.edges).toEqual([]);
    expect(byId(inn, 'role/majrur')?.position).toEqual(byId(majrur, 'role/majrur')?.position);
    expect(inn.nodes.every((n) => n.className?.includes('m-graph-enter'))).toBe(true);
  });

  it('a walk from a duplicate: leaving nodes shrink into the anchor’s new node', () => {
    const f = moveFrame({
      prev: majrur,
      next: folded,
      anchor: 'ref:fills:role/majrur',
      anchorTo: 'fam/umda',
      shrink: true,
    });
    const gone = byId(f, 'role/majrur'); // folded into its family on the map
    const chip = byId(folded, 'fam/umda');
    expect(gone?.className).toContain('m-graph-exit');
    expect((gone?.position.x ?? 0) + (gone?.width ?? 0) / 2).toBeCloseTo(
      (chip?.position.x ?? 0) + (chip?.width ?? 0) / 2,
    );
  });

  it('knows what is on screen, and whether a whole view fits right of the search card', () => {
    const n = byId(majrur, 'role/majrur');
    const screen = { w: 1000, h: 800 };
    const at = { x: 0, y: 0, zoom: 1 };
    expect(onScreen(majrur, 'role/majrur', at, screen)).toBe(true);
    const away = { x: -10_000, y: 0, zoom: 1 };
    expect(onScreen(majrur, 'role/majrur', away, screen)).toBe(false);
    expect(onScreen(majrur, 'no/such', at, screen)).toBe(false);
    const big = { w: majrur.w + 400, h: majrur.h + 100 };
    expect(fitsOn(majrur, { x: 10, y: 10, zoom: 1 }, big)).toBe(true);
    expect(fitsOn(majrur, { x: 10, y: 10, zoom: 1 }, big, 100)).toBe(false);
    expect(n?.data).toBeDefined();
  });
});

describe('the Ṣarf view (HANDOFF-sarf §7, motion S11)', () => {
  it('draws its three bands under its nodes, and every edge with a defined arrowhead', () => {
    const bands = sarf.nodes.filter((n) => n.type === 'ggroup');
    expect(bands.map((n) => n.id)).toEqual(['band:verbs', 'band:nouns', 'band:declensions']);
    const defined = new Set(MARKERS.map(([id]) => id));
    for (const e of sarf.edges) {
      expect(e.data?.colour).toMatch(/^var\(--/);
      expect(defined).toContain(e.data?.marker);
    }
    // A sign is drawn in its state's colour: its link from the class is the case's edge colour.
    const e = sarf.edges.find((x) => x.target === 'decl/muthanna:rafa');
    expect(e?.data?.colour).toBe('var(--case-raf-edge)');
  });

  it('from the map, the word classes both draw glide; the rest fade in where they are', () => {
    const change: Change = { prev: folded, next: sarf };
    const start = startFrame(change);
    expect(byId(start, 'class/ism')?.position).toEqual(byId(folded, 'class/ism')?.position);
    expect(byId(start, 'bab/a_u')?.className).toContain('m-graph-hidden');
    expect(byId(start, 'bab/a_u')?.position).toEqual(byId(sarf, 'bab/a_u')?.position);
    // Links fade (a ghost of the old ones), never drawn on.
    expect(start.edges).toEqual([]);
    const move = moveFrame(change);
    expect(byId(move, 'class/ism')?.position).toEqual(byId(sarf, 'class/ism')?.position);
    expect(byId(move, 'class/ism')?.className ?? '').not.toContain('m-graph-enter');
    expect(byId(move, 'bab/a_u')?.className).toContain('m-graph-enter');
    expect(byId(move, 'cx/jumla_ismiyya')?.className).toContain('m-graph-exit');
  });
});

describe('frames of a change', () => {
  const open: Change = { prev: folded, next: opened, anchor: 'fam/umda', grow: true };

  it('first frame: what stays is where it was, what comes waits unseen at the anchor', () => {
    const f = startFrame(open);
    const kept = byId(f, 'cx/jumla_ismiyya');
    expect(kept?.position).toEqual(byId(folded, 'cx/jumla_ismiyya')?.position);
    const role = byId(f, 'role/mubtada');
    expect(role?.className).toContain('m-graph-hidden');
    const chip = byId(folded, 'fam/umda');
    const at = {
      x: (chip?.position.x ?? 0) + (chip?.width ?? 0) / 2,
      y: (chip?.position.y ?? 0) + (chip?.height ?? 0) / 2,
    };
    expect((role?.position.x ?? 0) + (role?.width ?? 0) / 2).toBeCloseTo(at.x);
    expect((role?.position.y ?? 0) + (role?.height ?? 0) / 2).toBeCloseTo(at.y);
    // The box starts at the chip's size.
    expect(byId(f, 'fam/umda')?.width).toBe(chip?.width);
    // Old links leave as a ghost; React Flow draws none until the new ones.
    expect(f.edges).toEqual([]);
    expect(f.ghost).toBe(folded.edges);
    expect(f.phase).toBe('leaving');
  });

  it('second frame: everything at its new place; new nodes fade in, at most 4 stagger steps', () => {
    const f = moveFrame(open);
    expect(byId(f, 'role/mubtada')?.position).toEqual(byId(opened, 'role/mubtada')?.position);
    const entering = f.nodes.filter((n) => n.className?.includes('m-graph-enter'));
    expect(entering.length).toBeGreaterThan(0);
    for (const n of entering)
      expect((n.style as Record<string, number>)['--i']).toBeLessThanOrEqual(4);
    expect(f.phase).toBe('moving');
  });

  it('closing: leaving nodes go back into the anchor as they fade', () => {
    const close: Change = { prev: opened, next: folded, anchor: 'fam/umda', shrink: true };
    const f = moveFrame(close);
    const role = byId(f, 'role/mubtada');
    expect(role?.className).toContain('m-graph-exit');
    const chip = byId(folded, 'fam/umda');
    expect((role?.position.x ?? 0) + (role?.width ?? 0) / 2).toBeCloseTo(
      (chip?.position.x ?? 0) + (chip?.width ?? 0) / 2,
    );
  });

  it('then the new links fade in, and nothing that left remains', () => {
    const f = edgesFrame(opened);
    expect(f.edges).toBe(opened.edges);
    expect(f.nodes).toBe(opened.nodes);
    expect(f.ghost).toBeUndefined();
  });

  it('holds a node by the middle of its top edge', () => {
    const n = byId(folded, 'fam/umda');
    expect(holdPoint(folded, 'fam/umda')).toEqual({
      x: (n?.position.x ?? 0) + (n?.width ?? 0) / 2,
      y: n?.position.y,
    });
  });
});

it('a node lights up with its neighbours and the links between them', () => {
  const near = neighbourhoods(ismiyya.edges).get('role/mubtada');
  expect(near?.nodes).toContain('role/mubtada');
  expect(near?.nodes).toContain('cx/jumla_ismiyya');
  for (const id of near?.edges ?? []) {
    const e = ismiyya.edges.find((x) => x.id === id);
    expect([e?.source, e?.target]).toContain('role/mubtada');
  }
});

it('a shifted flow moves everything by the same amount, its bounds too', () => {
  const s = shifted(folded, 10, -20);
  const before = byId(folded, 'fam/umda');
  expect(byId(s, 'fam/umda')?.position).toEqual({
    x: (before?.position.x ?? 0) + 10,
    y: (before?.position.y ?? 0) - 20,
  });
  expect(s.edges[0]?.data?.points[0]).toEqual({
    x: (folded.edges[0]?.data?.points[0]?.x ?? 0) + 10,
    y: (folded.edges[0]?.data?.points[0]?.y ?? 0) - 20,
  });
  expect([s.x, s.y, s.w]).toEqual([10, -20, folded.w]);
});

it('holds an unmeasured node by its origin and shifts edge labels with their routes', () => {
  const role = byId(majrur, 'role/majrur');
  const [link] = majrur.edges;
  if (!role || !link?.data) throw new Error('Missing centre role or link');
  const edge = { ...link, id: 'unrouted', data: undefined };
  const label = { x: 20, y: 40, w: 30, h: 10, lines: ['اسم'] };
  const flow: Flow = {
    ...majrur,
    nodes: [{ ...role, width: undefined, height: undefined }],
    edges: [edge, { ...link, data: { ...link.data, label } }],
  };
  expect(holdPoint(flow, role.id)).toEqual(role.position);
  const atCorner = { w: role.position.x, h: role.position.y };
  expect(onScreen(flow, role.id, { x: 0, y: 0, zoom: 1 }, atCorner)).toBe(true);
  expect(holdPoint(flow, 'missing')).toBeUndefined();
  expect(shifted(flow, 0, 0)).toBe(flow);
  const moved = shifted(flow, 0, -10);
  expect(moved.edges[0]).toEqual(edge);
  expect(moved.edges[1]?.data?.label).toEqual({ ...label, y: 30 });
  expect(label.y).toBe(40);
});

describe('resized: the camera when the canvas changes size (full screen)', () => {
  const small = { w: 800, h: 600 };
  const big = { w: 1600, h: 1000 };
  const pad = 0.05;
  const graph = (w: number, h: number) => ({ x: 0, y: 0, w, h });

  it('keeps a wide graph at its right edge and its top, and comes back to the same place', () => {
    const g = graph(2000, 3000);
    const vp = { x: 760 - 2000, y: 30, zoom: 1 };
    const full = resized(vp, small, big, g, pad);
    expect(full).toEqual({ x: 1520 - 2000, y: 50, zoom: 1 });
    expect(resized(full, big, small, g, pad)).toEqual(vp);
  });

  it('keeps a graph that filled the width centred', () => {
    const g = graph(720, 3000);
    const vp = { x: 40, y: 30, zoom: 1 };
    const full = resized(vp, small, big, g, pad);
    expect(full.x).toBe(440);
    expect(resized(full, big, small, g, pad).x).toBe(40);
  });

  it('otherwise keeps the middle in the middle', () => {
    const g = graph(4000, 4000);
    const vp = { x: -1500, y: -1500, zoom: 1 };
    const full = resized(vp, small, big, g, pad);
    expect([full.x, full.y]).toEqual([-1100, -1300]);
  });

  it('leaves no blank paper past an edge that ran off the old canvas', () => {
    expect(resized({ x: -100, y: -2000, zoom: 1 }, small, big, graph(2000, 4000), pad).x).toBe(80);
    expect(resized({ x: -1100, y: -2000, zoom: 1 }, small, big, graph(2000, 4000), pad).x).toBe(
      -480,
    );
  });

  it('shows a graph whole once it fits', () => {
    const g = graph(1000, 500);
    const full = resized({ x: -600, y: 0, zoom: 1 }, small, big, g, pad);
    expect(full.x).toBe(80);
    expect(full.y).toBeGreaterThanOrEqual(50);
    expect(full.y + 500).toBeLessThanOrEqual(950);
  });
});
