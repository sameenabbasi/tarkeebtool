import {
  caseColours,
  type GNode,
  GRAPH_AR_PX,
  GRAPH_DASH,
  GRAPH_LABEL_LINE,
  GRAPH_PAD_X,
  type GraphLayout,
  type PlacedGraphNode,
  semantic,
} from '@tarkeeb/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { Viewport } from '@xyflow/react';
import { type ComponentType, type PropsWithChildren, type Ref, StrictMode, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MEDIA } from '../ui/breakpoints.ts';
import { DUR } from '../ui/motion.ts';
import * as flow from './flow.ts';
import { GraphCanvas, type GraphCanvasProps, type GraphTarget } from './GraphCanvas.tsx';

// jsdom has no layout. Stand in for React Flow's viewport and dispatch its supplied renderers,
// leaving the real bounds calculation, nodes, edges and all canvas interactions in place.
const origin = { x: 0, y: 0, zoom: 1 };
const camera = {
  getViewport: vi.fn(() => origin),
  setViewport: vi.fn(),
  setCenter: vi.fn(),
  getInternalNode: vi.fn(),
  zoomIn: vi.fn(),
  zoomOut: vi.fn(),
};
type Scene = PropsWithChildren<{
  nodes: flow.GraphFlowNode[];
  edges: flow.GraphFlowEdge[];
  nodeTypes: Record<'gnode' | 'ggroup', ComponentType<flow.GraphFlowNode>>;
  edgeTypes: { elk: ComponentType<flow.GraphFlowEdge> };
  onMoveEnd: (event: null, vp: Viewport) => void;
}>;
let scene: Scene;
vi.mock('@xyflow/react', async (importOriginal) => {
  const content = ({ children }: PropsWithChildren) => children;
  return {
    ...(await importOriginal<typeof import('@xyflow/react')>()),
    useReactFlow: () => camera,
    ReactFlowProvider: content,
    NodeToolbar: content,
    ViewportPortal: content,
    Handle: () => null,
    Panel: ({ ref, children }: PropsWithChildren<{ ref: Ref<HTMLDivElement> }>) => (
      <div ref={ref}>{children}</div>
    ),
    EdgeLabelRenderer: ({ children }: PropsWithChildren) => createPortal(children, document.body),
    ReactFlow: (props: Scene) => {
      scene = props;
      const Edge = props.edgeTypes.elk;
      return (
        <>
          {props.nodes.map((n) => {
            const Node = props.nodeTypes[n.type];
            return (
              <div key={n.id} className="react-flow__node" data-id={n.id}>
                <Node {...n} />
              </div>
            );
          })}
          <svg aria-hidden="true">
            {props.edges.map((e) => (
              <Edge key={e.id} {...e} />
            ))}
          </svg>
          {props.children}
        </>
      );
    },
    MiniMap: ({ nodeColor }: { nodeColor: (n: flow.GraphFlowNode) => string }) => (
      <svg aria-hidden="true">
        {scene.nodes.map((n) => (
          <rect key={n.id} fill={nodeColor(n)} />
        ))}
      </svg>
    ),
  };
});

function placed(id: string, x: number, attrs: Partial<GNode>): PlacedGraphNode {
  const node: GNode = { id, key: id, kind: 'class', title: id, ar: '', colour: 'none', ...attrs };
  return { node, x, y: 100, box: { w: 100, h: 50, en: node.en ? [node.en] : [] } };
}
const role = placed('role/majrur', 250, {
  kind: 'role',
  colour: 'jarr',
  ar: 'مجرور',
  en: 'object of a preposition',
  sub: 'required',
  title: 'role/majrur\nobject of a preposition\n\nGenitive',
  head: true,
  term: 'role/majrur',
  side: 'centre',
});
const noun = placed('class/ism', 50, {
  ar: 'اسم',
  en: 'noun',
  term: 'class/ism',
  side: 'fills',
  toggle: { kind: 'class', id: 'class/ism', open: false },
});
const phrase = placed('cx/jar_majrur', 450, {
  kind: 'cx',
  ar: 'جار ومجرور',
  term: 'cx/jar_majrur',
  side: 'used',
  dashed: true,
  to: { kind: 'construction', id: 'cx/jar_majrur' },
});
const layout: GraphLayout = {
  w: 600,
  h: 300,
  nodes: [phrase, role, noun],
  groups: [
    {
      group: {
        id: 'fam/majrurat',
        kind: 'family',
        ar: 'المجرورات',
        en: 'words that are always majroor',
        members: [role.node.id],
      },
      x: 230,
      y: 30,
      w: 140,
      h: 150,
    },
  ],
  edges: [
    {
      edge: {
        source: phrase.node.id,
        target: role.node.id,
        colour: semantic.linkNeutral,
        line: 'solid',
      },
      points: [
        { x: 450, y: 125 },
        { x: 350, y: 125 },
      ],
    },
    {
      edge: {
        source: role.node.id,
        target: noun.node.id,
        colour: caseColours.jarr.edge,
        line: 'dashed',
        title: 'accepts',
      },
      points: [
        { x: 250, y: 125 },
        { x: 150, y: 125 },
      ],
      label: { x: 175, y: 110, w: 50, h: 30, lines: ['يقبل'] },
    },
  ],
};
const map: GraphTarget = { key: 'map', view: { kind: 'map' }, layout };
const links: GraphTarget = { key: 'links', view: { kind: 'focus', id: role.node.id }, layout };
const answer = { asked: noun.node.id, path: [role.node.id, noun.node.id] };
const glide = expect.objectContaining({ duration: DUR.moderate, interpolate: 'linear' });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
function paint() {
  act(() => vi.advanceTimersToNextFrame());
  act(() => vi.advanceTimersToNextFrame());
}
function media(...queries: string[]) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: queries.includes(query),
    addEventListener() {},
    removeEventListener() {},
  }));
}
function setup(target: GraphTarget | null, extra: Partial<GraphCanvasProps> = {}) {
  const props = {
    onIntent: vi.fn(),
    onActivate: vi.fn(),
    onCloseFamily: vi.fn(),
    onViewport: vi.fn(),
  };
  const { container, rerender, unmount } = render(
    <GraphCanvas {...props} target={target} {...extra} />,
  );
  const canvas = container.querySelector<HTMLElement>('[data-graph-canvas]');
  if (!canvas) throw new Error('Canvas missing');
  const size = (width: number, height: number) => {
    Object.defineProperties(canvas, {
      clientWidth: { configurable: true, value: width },
      clientHeight: { configurable: true, value: height },
    });
  };
  size(800, 600);
  const show = (next: GraphTarget, options: Partial<GraphCanvasProps> = {}) =>
    rerender(<GraphCanvas {...props} target={next} {...options} />);
  return { ...props, canvas, size, show, unmount };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the interactive grammar drawing', () => {
  it('waits for the layout, then uses core geometry, minimap colours and routed, labelled links', () => {
    const { canvas, show, onCloseFamily } = setup(null, { status: 'Laying out…' });
    expect(screen.getByRole('status').textContent).toBe('Laying out…');
    expect(screen.queryByRole('button')).toBeNull();
    show(map);
    expect(screen.queryByRole('status')).toBeNull();
    expect(canvas.style.getPropertyValue('--g-pad-x')).toBe(`${GRAPH_PAD_X}px`);
    expect(canvas.style.getPropertyValue('--g-label-line')).toBe(String(GRAPH_LABEL_LINE));
    const centre = button('مجرور — object of a preposition — required');
    expect(centre.style.getPropertyValue('--g-ar')).toBe(`${GRAPH_AR_PX.role}px`);
    expect([centre.style.width, centre.style.height]).toEqual(['100px', '50px']);
    expect(centre.dataset.head).toBe('true');
    expect(centre.dataset.case).toBe('jarr');
    expect(within(centre).getByText('مجرور').dir).toBe('rtl');
    expect([...canvas.querySelectorAll('rect')].map((r) => r.getAttribute('fill'))).toEqual([
      'transparent',
      'var(--gold-600)',
      'var(--case-jarr-edge)',
      'var(--gold-300)',
    ]);
    const edge = screen.getByText('accepts').parentElement;
    expect(edge?.getAttribute('d')).toBe('M250,125 L150,125');
    expect(edge?.style.strokeDasharray).toBe(GRAPH_DASH.dashed);
    const marker = canvas.querySelector('marker path[style*="--case-jarr-edge"]')?.parentElement;
    expect(edge?.getAttribute('marker-end')).toBe(`url(#${marker?.id})`);
    const label = screen.getByText('يقبل').parentElement;
    expect([label?.lang, label?.dir, label?.style.transform]).toEqual([
      'ar',
      'rtl',
      'translate(175px, 110px)',
    ]);
    fireEvent.click(button('المجرورات — words that are always majroor. Click to hide its roles.'));
    expect(onCloseFamily).toHaveBeenCalledWith('fam/majrurat');
  });

  it('previews a node, dims only non-neighbours, and opens links with F except when typing or in a modal', () => {
    media(MEDIA.hover);
    const onShowLinks = vi.fn();
    const { onIntent, onActivate } = setup(map, {
      onShowLinks,
      search: <input aria-label="Find" />,
    });
    const f = { key: 'f', code: 'KeyF' };
    expect(fireEvent.keyDown(window, f)).toBe(true);
    const cx = button(/Click to open its diagram/);
    expect(cx.dataset.dashed).toBe('true');
    expect(cx.getAttribute('aria-keyshortcuts')).toBe('F');
    fireEvent.pointerEnter(cx);
    expect(onIntent).toHaveBeenCalledWith(phrase.node);
    expect(button(/^مجرور/).dataset.dim).toBeUndefined();
    expect(button(/show its subclasses/).dataset.dim).toBe('true');
    expect(screen.getByText('accepts').parentElement?.dataset.dim).toBe('true');
    expect(screen.getByText('يقبل').parentElement?.dataset.dim).toBe('true');
    const card = within(screen.getByRole('tooltip'));
    expect(card.getByText('Click to open its diagram')).toBeTruthy();
    expect(card.getByText('f').tagName).toBe('KBD');
    fireEvent.keyDown(screen.getByRole('textbox'), f);
    fireEvent.keyDown(window, { ...f, repeat: true });
    fireEvent.keyDown(window, { key: 'g', code: 'KeyG' });
    const dialog = document.createElement('dialog');
    dialog.open = true;
    document.body.append(dialog);
    fireEvent.keyDown(window, f);
    dialog.remove();
    expect(onShowLinks).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(window, f)).toBe(false);
    expect(onShowLinks).toHaveBeenCalledWith(phrase.node);
    fireEvent.click(cx);
    expect(onActivate).toHaveBeenCalledWith(phrase.node);
    fireEvent.pointerLeave(cx);
    expect(screen.getByRole('tooltip').dataset.state).toBe('exit');
    tick(DUR.fast);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(button(/show its subclasses/).dataset.dim).toBeUndefined();
  });

  it('shows the card on keyboard focus but not taps, and reveals only off-screen measured bounds', () => {
    const { onIntent } = setup(map);
    const node = button(/^مجرور/);
    const matches = vi.spyOn(node, 'matches').mockReturnValue(false);
    fireEvent.focus(node);
    expect(onIntent).toHaveBeenCalledWith(role.node);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(camera.getInternalNode).not.toHaveBeenCalled();
    fireEvent.blur(node);
    matches.mockReturnValue(true);
    fireEvent.focus(node); // not yet registered with React Flow
    const card = within(screen.getByRole('tooltip'));
    expect(card.getAllByText('object of a preposition')).toHaveLength(1);
    expect(card.getByText('Genitive')).toBeTruthy();
    expect(card.getByText('role/majrur')).toBeTruthy();
    fireEvent.blur(node);
    camera.getInternalNode.mockReturnValue({
      measured: {},
      internals: { positionAbsolute: { x: 0, y: 0 } },
    });
    fireEvent.focus(node);
    expect(camera.setCenter).not.toHaveBeenCalled();
    fireEvent.blur(node);
    camera.getViewport.mockReturnValue({ x: 20, y: 10, zoom: 2 });
    camera.getInternalNode.mockReturnValue({
      measured: { width: 100, height: 50 },
      internals: { positionAbsolute: { x: 300, y: 80 } },
    });
    fireEvent.focus(node);
    expect(camera.setCenter).toHaveBeenCalledWith(
      350,
      105,
      expect.objectContaining({ zoom: 2, duration: DUR.moderate }),
    );
    fireEvent.blur(node);
    tick(DUR.fast);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('marks the selected verb form and dims its unrelated neighbours, with the panel still in full screen', () => {
    const bab = placed('bab/a_u', 10, { kind: 'bab', bab: 'bab/a_u', ar: 'نصر' });
    const group = {
      group: { id: 'band:verbs', kind: 'band' as const, en: 'Verbs', members: [bab.node.id] },
      x: 0,
      y: 0,
      w: 150,
      h: 200,
    };
    const sarf: GraphTarget = {
      key: 'sarf',
      view: { kind: 'sarf' },
      layout: { ...layout, nodes: [bab, noun], groups: [group], edges: [] },
    };
    const { canvas, show } = setup(sarf);
    const verb = button(/see its principal parts/);
    expect(verb.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('Verbs').closest('button')).toBeNull();
    fireEvent.pointerEnter(verb);
    expect(verb.dataset.dim).toBeUndefined();
    expect(button(/noun/).dataset.dim).toBe('true');
    show(sarf, { chosen: bab.node.id, aside: <aside>Principal parts</aside> });
    expect(verb.dataset.chosen).toBe('true');
    expect(verb.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button('Full screen'));
    expect(canvas.dataset.full).toBe('window');
    expect(within(canvas).getByText('Principal parts')).toBeTruthy();
    fireEvent.click(button('Leave full screen'));
    expect(canvas.dataset.full).toBeUndefined();
  });

  it('pins the asked path, temporarily lighting a hovered neighbourhood instead', () => {
    const { canvas } = setup(links, answer);
    paint();
    const cx = button('جار ومجرور; Enter walks to it');
    expect(cx.dataset.dim).toBe('true');
    expect(button(/^مجرور/).getAttribute('aria-current')).toBe('true');
    const toggle = button(/open or close/);
    expect(toggle.dataset.asked).toBe('true');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    const path = screen.getByText('accepts').parentElement;
    expect(path?.dataset.path).toBe('true');
    expect(screen.getByText('Used in').style.transform).toContain('translate(500px, 100px)');
    expect(screen.getByText('Filled by').style.transform).toContain('translate(100px, 100px)');
    fireEvent.pointerEnter(cx);
    expect(path?.dataset.dim).toBe('true');
    expect(cx.dataset.dim).toBeUndefined();
    fireEvent.pointerLeave(cx);
    expect(path?.dataset.dim).toBeUndefined();
    expect(canvas.dataset.graphPhase).toBe('idle');
  });
});

describe('framing the graph', () => {
  it.each([false, true])(
    'reserves space only for a narrow card and respects reduced motion (%s) on toolbar actions',
    (reduced) => {
      if (reduced) media(MEDIA.reducedMotion);
      const { canvas } = setup(map, { search: <input aria-label="Search" /> });
      const panel = screen.getByRole('textbox').parentElement;
      if (!panel) throw new Error('Missing panel');
      vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 0, 800, 600));
      const bounds = vi
        .spyOn(panel, 'getBoundingClientRect')
        .mockReturnValue(new DOMRect(20, 0, 200, 80));
      paint();
      expect(camera.setViewport).toHaveBeenCalledWith({ x: 200, y: 150, zoom: 1 }, undefined);
      bounds.mockReturnValue(new DOMRect(20, 0, 800, 80));
      fireEvent.click(button('Zoom in'));
      fireEvent.click(button('Zoom out'));
      fireEvent.click(button('Fit the whole graph'));
      const opts = reduced ? undefined : glide;
      expect(camera.zoomIn).toHaveBeenCalledWith(opts);
      expect(camera.zoomOut).toHaveBeenCalledWith(opts);
      expect(camera.setViewport).toHaveBeenLastCalledWith({ x: 25, y: 112.5, zoom: 1.25 }, opts);
    },
  );

  it.each([
    { target: map, width: 2000, x: -448, y: 36, zoom: 0.6 }, // readable from the right
    { target: map, width: 400, x: 150, y: 36, zoom: 1.25 }, // narrow column centred
    {
      target: { ...map, view: { kind: 'construction' as const, id: phrase.node.id } },
      width: 2000,
      x: 100,
      y: 36,
      zoom: 0.6,
    },
    { target: links, width: 2000, x: 220, y: 225, zoom: 0.6 },
  ])(
    'opens a tall $target.view.kind at reading size ($width px wide)',
    ({ target, width, x, y, zoom }) => {
      setup({ ...target, layout: { ...layout, w: width, h: 3000 } });
      paint();
      expect(camera.setViewport).toHaveBeenCalledWith({ x, y, zoom }, undefined);
    },
  );

  it('keeps the camera still on empty or unchanged measurements, and preserves its centre on resize', () => {
    let notify: () => void;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          notify = callback;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    const { size, show, unmount } = setup(null);
    const resize = (w: number, h: number) => {
      size(w, h);
      notify();
    };
    resize(800, 600);
    show(map);
    paint();
    camera.setViewport.mockClear();
    camera.getViewport.mockReturnValue({ x: 100, y: 150, zoom: 1 });
    resize(800, 600);
    resize(0, 0);
    resize(800, 600);
    expect(camera.setViewport).not.toHaveBeenCalled();
    resize(1000, 800);
    expect(camera.setViewport).toHaveBeenCalledWith({ x: 200, y: 250, zoom: 1 });
    unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it('holds an opening in place, saves the pan in unshifted coordinates and restores it on return', () => {
    const { show, onViewport } = setup(map);
    paint();
    camera.setViewport.mockClear();
    const shifted = { ...layout, nodes: [{ ...role, x: 220, y: 140 }, phrase, noun] };
    show({ ...map, key: 'open', layout: shifted, anchor: role.node.id, hold: true });
    paint();
    expect(camera.setViewport).not.toHaveBeenCalled();
    expect(screen.getByText('مجرور')).toBeTruthy();
    scene.onMoveEnd(null, { x: 10, y: 15, zoom: 2 });
    const viewport = { x: 70, y: -65, zoom: 2 };
    expect(onViewport).toHaveBeenCalledWith(map.view, viewport);
    show(links);
    paint();
    show({ ...map, layout: shifted, viewport });
    paint();
    expect(camera.setViewport).toHaveBeenLastCalledWith(viewport, glide);
    tick(DUR.moderate + DUR.normal);
    expect(screen.queryByText('Used in')).toBeNull();
  });

  it('does not offset a layout when its previous anchor is gone', () => {
    const { show, onViewport } = setup(map);
    paint();
    show({
      ...map,
      key: 'closed',
      anchor: noun.node.id,
      hold: true,
      layout: { ...layout, nodes: [role, phrase], edges: layout.edges.slice(0, 1) },
    });
    paint();
    tick(DUR.moderate);
    expect(screen.queryByText('noun')).toBeNull();
    scene.onMoveEnd(null, origin);
    expect(onViewport).toHaveBeenCalledWith(map.view, origin);
  });

  it('brings an off-screen held anchor back at the current zoom', () => {
    const { show } = setup(map);
    paint();
    camera.getViewport.mockReturnValue({ x: -900, y: 0, zoom: 2 });
    show({ ...map, key: 'open', anchor: role.node.id, hold: true });
    paint();
    expect(camera.setViewport).toHaveBeenLastCalledWith({ x: -200, y: -50, zoom: 2 }, glide);
  });
});

describe('walking to a term', () => {
  it('holds the search result when visible, then glides if the new layout no longer fits', () => {
    const { canvas, show } = setup(map);
    paint();
    camera.setViewport.mockClear();
    show({ ...links, anchor: 'search', anchorTo: role.node.id, walk: true, hold: true }, answer);
    expect(canvas.dataset.graphPhase).toBe('leaving');
    const ghost = canvas.querySelectorAll<SVGPathElement>('.m-graph-ghost path');
    expect(ghost).toHaveLength(2);
    expect(ghost[0]?.getAttribute('d')).toBe('M450,125 L350,125');
    expect(ghost[1]?.style.strokeDasharray).toBe(GRAPH_DASH.dashed);
    paint();
    expect(camera.setViewport).not.toHaveBeenCalled();
    expect(canvas.dataset.graphPhase).toBe('moving');
    expect(screen.queryByText('Used in')).toBeNull();
    expect(button(/^جار/).dataset.dim).toBeUndefined();
    tick(DUR.moderate);
    expect(canvas.dataset.graphPhase).toBe('edges');
    expect(canvas.querySelector('.m-graph-ghost')).toBeNull();
    expect(screen.getByText('accepts').parentElement?.dataset.path).toBe('true');
    tick(DUR.normal);
    expect(canvas.dataset.graphPhase).toBe('idle');
    show({
      ...links,
      key: 'large',
      layout: { ...layout, h: 3000 },
      anchor: role.node.id,
      hold: true,
      walk: true,
    });
    paint();
    expect(camera.setViewport).toHaveBeenCalledWith(
      { x: 48, y: expect.closeTo(153.33, 2), zoom: 704 / 600 },
      glide,
    );
  });

  it('crossfades from an unseen term and transfers focus without a competing keyboard pan', () => {
    const { show, canvas } = setup(links);
    paint();
    camera.getViewport.mockReturnValue({ x: -2000, y: 0, zoom: 1 });
    const empty = placed('empty:used', 460, {
      placeholder: true,
      side: 'used',
      en: 'Used in nothing',
    });
    const next = { ...layout, nodes: [empty, role, noun], edges: layout.edges.slice(1) };
    show({
      ...links,
      key: 'walk',
      layout: next,
      anchor: role.node.id,
      hold: true,
      walk: true,
      focus: role.node.id,
    });
    expect(canvas.dataset.graphPhase).toBe('leaving');
    expect(screen.getByText('Used in').style.transform).toContain('500px');
    expect(screen.queryByText('Used in nothing')).toBeNull();
    tick(DUR.fast);
    expect(canvas.dataset.graphPhase).toBe('fading');
    expect(screen.queryByText('Used in')).toBeNull();
    expect(camera.setViewport).toHaveBeenLastCalledWith({ x: 25, y: 112.5, zoom: 1.25 }, undefined);
    const placeholder = screen.getByText('Used in nothing');
    expect(placeholder.closest('button')).toBeNull();
    expect(placeholder.parentElement?.dataset.dim).toBeUndefined();
    const centre = button(/^مجرور/);
    vi.spyOn(centre, 'matches').mockReturnValue(true);
    paint();
    expect(document.activeElement).toBe(centre);
    expect(camera.getInternalNode).not.toHaveBeenCalled();
    tick(DUR.moderate - DUR.fast);
    expect(canvas.dataset.graphPhase).toBe('edges');
    expect(screen.getByText('Used in').style.transform).toContain('510px');
    tick(DUR.normal);
    expect(canvas.dataset.graphPhase).toBe('idle');
    expect(placeholder.parentElement?.dataset.dim).toBe('true');
  });

  it('under reduced motion shows the new nodes and links immediately, with no camera animation', () => {
    media(MEDIA.reducedMotion);
    const { canvas, show } = setup({ ...map, layout: { ...layout, nodes: [role], edges: [] } });
    paint();
    show({ ...links, walk: true, focus: noun.node.id });
    expect(canvas.dataset.graphPhase).toBe('edges');
    expect(screen.getByText('accepts')).toBeTruthy();
    paint();
    expect(camera.setViewport).toHaveBeenLastCalledWith({ x: 25, y: 112.5, zoom: 1.25 }, undefined);
    expect(document.activeElement).toBe(button(/open or close/));
    tick(DUR.fast);
    expect(canvas.dataset.graphPhase).toBe('idle');
    const centre = button(/^مجرور/);
    vi.spyOn(centre, 'matches').mockReturnValue(true);
    camera.getInternalNode.mockReturnValue({
      measured: {},
      internals: { positionAbsolute: { x: 1000, y: 20 } },
    });
    fireEvent.focus(centre);
    expect(camera.setCenter).toHaveBeenCalledWith(1000, 20, { zoom: 1 });
  });

  it('frames an off-screen answer on arrival or automatic reveal but not a manual toggle', () => {
    const viewport = { x: -200, y: 0, zoom: 1 };
    const { show } = setup({ ...links, viewport }, answer);
    paint();
    const pathView = { x: 150, y: 143.75, zoom: 1.25 };
    expect(camera.setViewport).toHaveBeenCalledWith(pathView, undefined);
    show({ ...links, key: 'manual', viewport }, answer);
    paint();
    expect(camera.setViewport).toHaveBeenLastCalledWith(viewport, glide);
    show({ ...links, key: 'auto', viewport, framePath: true }, answer);
    paint();
    expect(camera.setViewport).toHaveBeenLastCalledWith(pathView, glide);
  });
});

const pending = new Promise<never>(() => {});
function Loading(): never {
  throw pending;
}

describe('canvas lifecycle', () => {
  const handlers = {
    onIntent: vi.fn(),
    onActivate: vi.fn(),
    onCloseFamily: vi.fn(),
    onViewport: vi.fn(),
  };

  it('still opens without motion on a strict-mode remount and ignores late moves after teardown', () => {
    const { container, unmount } = render(
      <StrictMode>
        <GraphCanvas {...handlers} target={map} />
      </StrictMode>,
    );
    expect(container.querySelector('[data-graph-canvas]')?.getAttribute('data-graph-phase')).toBe(
      'idle',
    );
    const { onMoveEnd } = scene;
    unmount();
    onMoveEnd(null, origin);
    paint();
    expect(handlers.onViewport).not.toHaveBeenCalled();
    expect(camera.setViewport).not.toHaveBeenCalled();
  });

  it('uses the fallback camera size while Suspense detaches the canvas during first paint', () => {
    const tree = (loading: boolean) => (
      <Suspense fallback="Loading">
        <GraphCanvas {...handlers} target={map} />
        {loading && <Loading />}
      </Suspense>
    );
    const { rerender } = render(tree(false));
    rerender(tree(true));
    expect(screen.getByText('Loading')).toBeTruthy();
    paint();
    expect(camera.setViewport).toHaveBeenCalledWith({ x: 25, y: 112.5, zoom: 1.25 }, undefined);
  });

  it('frames partially measured nodes and omits unrouted edges even from the fading overlay', () => {
    const families = [
      { id: 'a', kind: 'family' as const, ar: 'عمدة', members: [] },
      { id: 'b', kind: 'family' as const, en: 'Pillars', members: [] },
    ];
    const partial = flow.toFlow({
      ...layout,
      h: 3000,
      groups: families.map((group, x) => ({ group, x, y: 0, w: 100, h: 50 })),
    });
    const centre = partial.nodes.find((n) => n.id === role.node.id);
    if (!centre) throw new Error('Missing centre');
    delete centre.height;
    delete centre.width;
    partial.edges.push({ id: 'pending', source: noun.node.id, target: role.node.id });
    const adapt = vi.spyOn(flow, 'toFlow').mockReturnValueOnce(partial);
    const { canvas, show } = setup(links);
    paint();
    expect(camera.setViewport).toHaveBeenCalledWith(
      { x: expect.closeTo(106.67, 2), y: expect.closeTo(182.67, 2), zoom: 704 / 600 },
      undefined,
    );
    expect(button(/عمدة.*hide its roles/).getAttribute('aria-label')).not.toContain('undefined');
    expect(button(/Pillars.*hide its roles/).getAttribute('aria-label')).not.toContain('undefined');
    expect(canvas.querySelectorAll('path[marker-end]')).toHaveLength(2);
    show(map);
    expect(canvas.querySelectorAll('.m-graph-ghost path')).toHaveLength(2);
    adapt.mockReturnValueOnce(partial);
    show({ ...links, framePath: true, viewport: { ...origin, x: -900 } }, answer);
    paint();
    expect(camera.setViewport).toHaveBeenLastCalledWith({ x: 212.5, y: 143.75, zoom: 1.25 }, glide);
  });
});
