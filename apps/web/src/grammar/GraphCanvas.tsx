import '@xyflow/react/dist/base.css';
import {
  type GNode,
  GRAPH_DASH,
  type GraphLayout,
  type GraphView,
  graphEdgePath,
} from '@tarkeeb/core';
import {
  type EdgeTypes,
  getViewportForBounds,
  MiniMap,
  type NodeTypes,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Viewport,
  ViewportPortal,
} from '@xyflow/react';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { matchKey } from '../editor/keymap.ts';
import { Button } from '../ui/Button.tsx';
import { MEDIA, useMedia } from '../ui/breakpoints.ts';
import { Icon } from '../ui/Icon.tsx';
import { cubicBezier, DUR, EASE, useReducedMotion } from '../ui/motion.ts';
import { isField, modalUp } from '../ui/roving.ts';
import { useFullscreen } from '../ui/useFullscreen.ts';
import {
  appearFrame,
  type Change,
  type ColumnCaption,
  columnCaptions,
  edgesFrame,
  type Flow,
  type Frame,
  fadeInFrame,
  fadeOutFrame,
  fitsOn,
  type GraphFlowNode,
  holdPoint,
  MARKERS,
  moveFrame,
  neighbourhoods,
  onScreen,
  resized,
  restFrame,
  type Size,
  shifted,
  startFrame,
  toFlow,
} from './flow.ts';
import styles from './Graph.module.css';
import { type GraphUi, GraphUiContext } from './GraphUi.tsx';
import { GEOMETRY } from './geometry.ts';
import { ElkEdge, GraphGroup, GraphNode } from './nodes.tsx';
import { askedNodes, litPath } from './search.ts';

const nodeTypes: NodeTypes = { gnode: GraphNode, ggroup: GraphGroup } as NodeTypes;
const edgeTypes: EdgeTypes = { elk: ElkEdge } as EdgeTypes;

const ease = cubicBezier(EASE.standard);
const glide = { duration: DUR.moderate, ease, interpolate: 'linear' as const };
/** Fitting a view never zooms in past this (a small construction stays at a readable size). */
const FIT_MAX_ZOOM = 1.25;
const MIN_ZOOM = 0.05;
const FIT_PADDING = 0.06;
/** A view opens at least this close (its text readable), when all of it would be smaller. */
const READ_ZOOM = 0.6;

/** What the canvas shows: a view's layout, and how it came to change. */
export interface GraphTarget {
  /** One per view and open state; a new key is a new layout to go to. */
  key: string;
  view: GraphView;
  layout: GraphLayout;
  /** The node the change is about (clicked, opened or closed). */
  anchor?: string;
  /** The anchor's node in the new layout when its key changes (a duplicate walked from), else
   * also the node to anchor on when `anchor` isn't drawn (a term picked from the search). */
  anchorTo?: string;
  /** New nodes grow out of the anchor (drill in, open); leaving ones shrink into it (close). */
  grow?: boolean;
  shrink?: boolean;
  /** Keep the anchor where it is on screen (opening or closing in place). */
  hold?: boolean;
  /**
   * Entering or walking a focus view (timelines K, L): held on the anchor when it is on screen,
   * the camera framing the new layout if it doesn't fit; else a crossfade, the camera set at once.
   */
  walk?: boolean;
  /** After the change, frame an answer's path if part of it is off screen (timeline M). */
  framePath?: boolean;
  /** The node that takes DOM focus once drawn (a walk made from a focused node). */
  focus?: string;
  /** Where the camera goes (a viewport kept from an earlier visit); otherwise it fits the view. */
  viewport?: Viewport;
}

export interface GraphCanvasProps {
  target: GraphTarget | null;
  onActivate(g: GNode): void;
  onCloseFamily(id: string): void;
  onIntent(g: GNode): void;
  /** The camera came to rest (kept per view, so coming back finds it where it was). */
  onViewport(view: GraphView, vp: Viewport): void;
  /** Shown over the canvas while the first layout is on its way. */
  status?: string;
  /** `f` on the hovered or focused node: show its links (the page decides where that goes). */
  onShowLinks?(g: GNode): void;
  /** The search card, in a panel at the top left (it stays in full screen). */
  search?: ReactNode;
  /** A focus view's answer: the path to light (term ids, role first) and the asked term. */
  path?: readonly string[] | null;
  asked?: string | null;
  /**
   * A side panel under the search card, in the column every view keeps clear for it (it stays
   * in full screen): the Ṣarf view's verb form, `chosen`, whose node wears the selected ring.
   */
  aside?: ReactNode;
  chosen?: string | null;
}

export function GraphCanvas(props: GraphCanvasProps) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}

const afterPaint = (fn: () => void) => {
  let id = requestAnimationFrame(() => {
    id = requestAnimationFrame(fn);
  });
  return () => cancelAnimationFrame(id);
};

function Canvas({
  target,
  onActivate,
  onCloseFamily,
  onIntent,
  onViewport,
  status,
  onShowLinks,
  search,
  path,
  asked,
  aside,
  chosen = null,
}: GraphCanvasProps) {
  const rf = useReactFlow();
  const reduced = useReducedMotion();
  const cards = useMedia(MEDIA.hover);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [flow, setFlow] = useState<Flow | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  /** A focus view's column captions as they were before the change (they fade out first). */
  const [oldCaptions, setOldCaptions] = useState<ColumnCaption[]>([]);
  const shown = useRef<{ target: GraphTarget; flow: Flow } | null>(null);
  const cancel = useRef<(() => void)[]>([]);
  const pathNow = useRef(path);
  pathNow.current = path;
  const full = useFullscreen(box);

  const screen = useCallback(
    (): Size => ({ w: box.current?.clientWidth ?? 800, h: box.current?.clientHeight ?? 600 }),
    [],
  );

  /**
   * How far the search card reaches into the canvas from its left edge: a view fits right of it.
   * On a narrow canvas the card spans it all (and its results cover it), so nothing is kept clear.
   */
  const inset = useCallback(() => {
    const p = panel.current?.getBoundingClientRect();
    const el = box.current?.getBoundingClientRect();
    if (!p || !el) return 0;
    const right = p.right - el.left;
    return right > 0 && right < el.width / 2 ? right : 0;
  }, []);

  /** The viewport that shows a box (in flow space) in the canvas, right of the search card. */
  const framing = useCallback(
    (b: { x: number; y: number; w: number; h: number }): Viewport => {
      const { w, h } = screen();
      const left = inset();
      const vp = getViewportForBounds(
        { x: b.x, y: b.y, width: b.w, height: b.h },
        w - left,
        h,
        MIN_ZOOM,
        FIT_MAX_ZOOM,
        FIT_PADDING,
      );
      return { ...vp, x: vp.x + left };
    },
    [screen, inset],
  );

  /** The viewport that shows a whole flow in the canvas. */
  const whole = useCallback((f: Flow): Viewport => framing(f), [framing]);

  /**
   * Where a view opens: all of it when that is readable; else as wide as fits (never below
   * READ_ZOOM) from the top, centred on `focus` (a construction's own node) when given, or from its
   * right edge when still too wide. The map is a long column: scrolling then reads down it.
   */
  const fitted = useCallback(
    (f: Flow, focus?: string, middle = false): Viewport => {
      const all = whole(f);
      if (all.zoom >= READ_ZOOM) return all;
      const { w, h } = screen();
      const left = inset();
      const room = w - left;
      const zoom = Math.max(
        READ_ZOOM,
        Math.min(FIT_MAX_ZOOM, (room * (1 - 2 * FIT_PADDING)) / f.w),
      );
      const y = h * FIT_PADDING - f.y * zoom;
      const at = focus ? holdPoint(f, focus) : undefined;
      if (at && middle) {
        // A term's links too big to show whole: the term in the middle, its columns either side.
        const n = f.nodes.find((x) => x.id === focus);
        const mid = at.y + (n?.height ?? 0) / 2;
        return { zoom, x: left + room / 2 - at.x * zoom, y: h / 2 - mid * zoom };
      }
      if (at) return { zoom, x: left + room / 2 - at.x * zoom, y };
      // Wider than the canvas: start where reading starts, at the right (the flow runs leftward).
      const x =
        f.w * zoom > room
          ? w * (1 - FIT_PADDING) - (f.x + f.w) * zoom
          : left + (room - f.w * zoom) / 2 - f.x * zoom;
      return { zoom, x, y };
    },
    [whole, screen, inset],
  );

  useEffect(() => {
    if (!target) return;
    for (const c of cancel.current) c();
    cancel.current = [];
    const prev = shown.current;
    let next = toFlow(target.layout);
    // A walk anchors on the clicked (or picked) node only when it can be seen; a term picked from
    // the search is anchored on its own node, if the old view drew it.
    const anchor =
      target.anchor && prev && !prev.flow.nodes.some((n) => n.id === target.anchor)
        ? target.anchorTo
        : target.anchor;
    const seen = Boolean(anchor && prev && onScreen(prev.flow, anchor, rf.getViewport(), screen()));
    const fade = Boolean(target.walk && prev && !seen);
    // Opening or closing in place: the new layout moves so the clicked node stays exactly where it
    // was, and the camera need not move in step with the glide.
    let a: ReturnType<typeof holdPoint>;
    if (target.hold && !fade && anchor && prev) {
      a = holdPoint(prev.flow, anchor);
      const b = holdPoint(next, target.anchorTo ?? anchor);
      if (a && b) next = shifted(next, a.x - b.x, a.y - b.y);
    }
    setOldCaptions(
      prev && prev.target.view.kind === 'focus' && target.view.kind === 'focus'
        ? columnCaptions(prev.flow)
        : [],
    );
    shown.current = { target, flow: next };
    setFlow(next);
    setHovered(null);
    /** An answer's path, in the new layout: framed when part of it is off screen (timeline M). */
    // An answer's path is framed when part of it would be off screen: on arrival, on a walk, and
    // when a toggle opened for it (timeline M). Never after the learner's own opening or closing.
    const framesPath = target.view.kind === 'focus' && (!prev || target.walk || target.framePath);
    const pathBox = (vp: Viewport) => {
      if (!framesPath || target.view.kind !== 'focus') return undefined;
      const lit = litPath(
        next.nodes.flatMap((n) => (n.type === 'gnode' ? [{ ...n.data.g, id: n.id }] : [])),
        next.edges,
        target.view.id,
        pathNow.current ?? [],
      );
      const nodes = next.nodes.filter((n) => lit?.nodes.has(n.id));
      if (!nodes.length) return undefined;
      if (nodes.every((n) => onScreen(next, n.id, vp, screen()))) return undefined;
      const x = Math.min(...nodes.map((n) => n.position.x));
      const y = Math.min(...nodes.map((n) => n.position.y));
      const x1 = Math.max(...nodes.map((n) => n.position.x + (n.width ?? 0)));
      const y1 = Math.max(...nodes.map((n) => n.position.y + (n.height ?? 0)));
      return { x, y, w: x1 - x, h: y1 - y };
    };
    /** Where the camera goes for this change; null: it stays. */
    const aim = (): Viewport | null => {
      const centre = target.view.kind === 'focus' ? target.view.id : undefined;
      if (a && target.walk) {
        // Held on the anchor; framed in the same glide if the new layout doesn't fit.
        return fitsOn(next, rf.getViewport(), screen(), inset())
          ? null
          : fitted(next, centre, true);
      }
      if (a) {
        // Held: the camera stays, unless the node is off screen (reached some other way).
        const vp = rf.getViewport();
        const el = box.current;
        const sx = a.x * vp.zoom + vp.x;
        const sy = a.y * vp.zoom + vp.y;
        if (el && (sx < 0 || sy < 0 || sx > el.clientWidth || sy > el.clientHeight))
          return {
            x: el.clientWidth / 2 - a.x * vp.zoom,
            y: el.clientHeight / 4 - a.y * vp.zoom,
            zoom: vp.zoom,
          };
        return null;
      }
      if (target.viewport) return target.viewport;
      if (centre) return fitted(next, centre, true);
      return fitted(next, target.view.kind === 'construction' ? target.view.id : undefined);
    };
    const camera = (animate: boolean) => {
      const opts = animate && !reduced ? glide : undefined;
      const to = aim();
      const path = pathBox(to ?? rf.getViewport());
      if (path) void rf.setViewport(framing(path), opts);
      else if (to) void rf.setViewport(to, opts);
    };

    const focusNode = () => {
      if (!target.focus) return;
      box.current
        ?.querySelector<HTMLElement>(
          `.react-flow__node[data-id="${CSS.escape(target.focus)}"] button`,
        )
        ?.focus({ preventScroll: true });
    };
    if (!prev) {
      // First paint: nothing animates on load.
      setFrame(restFrame(next));
      cancel.current.push(afterPaint(() => camera(false)));
      return;
    }
    if (fade && !reduced) {
      // Not on screen: the old view fades out, then the new one fades in where it is, the camera
      // set at once (timeline K).
      setFrame(fadeOutFrame(prev.flow));
      const t0 = window.setTimeout(() => {
        setFrame(fadeInFrame(next));
        camera(false);
        cancel.current.push(afterPaint(focusNode));
      }, DUR.fast);
      const t1 = window.setTimeout(() => setFrame(edgesFrame(next)), DUR.moderate);
      const t2 = window.setTimeout(() => setFrame(restFrame(next)), DUR.moderate + DUR.normal);
      cancel.current.push(
        () => window.clearTimeout(t0),
        () => window.clearTimeout(t1),
        () => window.clearTimeout(t2),
      );
      return;
    }
    if (reduced) {
      // Straight to the new layout; only what appears fades in.
      setFrame(appearFrame(prev.flow, next));
      cancel.current.push(
        afterPaint(() => {
          camera(false);
          focusNode();
        }),
      );
      const t = window.setTimeout(() => setFrame(restFrame(next)), DUR.fast);
      cancel.current.push(() => window.clearTimeout(t));
      return;
    }
    const change: Change = {
      prev: prev.flow,
      next,
      anchor,
      anchorTo: target.anchorTo,
      grow: target.grow,
      shrink: target.shrink,
    };
    setFrame(startFrame(change));
    cancel.current.push(
      afterPaint(() => {
        setFrame(moveFrame(change));
        camera(true);
        focusNode();
        const t1 = window.setTimeout(() => setFrame(edgesFrame(next)), DUR.moderate);
        const t2 = window.setTimeout(() => setFrame(restFrame(next)), DUR.moderate + DUR.normal);
        cancel.current.push(
          () => window.clearTimeout(t1),
          () => window.clearTimeout(t2),
        );
      }),
    );
  }, [target, reduced, rf, fitted, framing, screen, inset]);

  useEffect(
    () => () => {
      // A remount starts at rest; no late move should be saved for a detached canvas.
      shown.current = null;
      for (const c of cancel.current) c();
    },
    [],
  );

  // The canvas changing size (full screen on or off, the window resized) keeps the camera's place.
  const observeCanvas = useCallback(
    (el: HTMLDivElement) => {
      box.current = el;
      let last: Size | null = null;
      const ro = new ResizeObserver(() => {
        const now = { w: el.clientWidth, h: el.clientHeight };
        const was = last;
        last = now;
        const s = shown.current;
        if (!s || !was?.w || !was.h || !now.w || !now.h) return;
        if (was.w === now.w && was.h === now.h) return;
        void rf.setViewport(resized(rf.getViewport(), was, now, s.flow, FIT_PADDING));
      });
      ro.observe(el);
      return () => {
        ro.disconnect();
        box.current = null;
      };
    },
    [rf],
  );

  const near = useMemo(() => (flow ? neighbourhoods(flow.edges) : new Map()), [flow]);
  const phase = frame?.phase ?? 'idle';
  const busy = phase !== 'idle';
  const busyNow = useRef(busy);
  busyNow.current = busy;
  const centre = target?.view.kind === 'focus' ? target.view.id : null;
  const pathNodes = useMemo(
    () => flow?.nodes.flatMap((n) => (n.type === 'gnode' ? [{ ...n.data.g, id: n.id }] : [])) ?? [],
    [flow],
  );
  // An answer's path lights once the nodes have arrived (with the links, at 300 ms; row 57).
  const pin = useMemo(
    () => (centre && flow && path ? litPath(pathNodes, flow.edges, centre, path) : null),
    [centre, flow, path, pathNodes],
  );
  const askedSet = useMemo(
    () => (centre ? askedNodes(pathNodes, centre, asked ?? null) : new Set<string>()),
    [centre, pathNodes, asked],
  );
  const captions = useMemo(() => (centre && flow ? columnCaptions(flow) : []), [centre, flow]);
  const lighting = phase === 'idle' || phase === 'edges' ? pin : null;

  // `f` on the hovered (or focused) node shows its links. Never while typing or behind a modal.
  const hoveredNow = useRef(hovered);
  hoveredNow.current = hovered;
  useEffect(() => {
    if (!onShowLinks) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || isField(e.target) || modalUp()) return;
      if (matchKey(e, 'grammar')?.id !== 'graphLinks') return;
      const id = hoveredNow.current;
      const n = id ? shown.current?.flow.nodes.find((x) => x.id === id) : undefined;
      if (n?.type !== 'gnode') return;
      e.preventDefault();
      onShowLinks(n.data.g);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onShowLinks]);

  const reveal = useCallback(
    (id: string) => {
      // While a change runs the camera has its own way to go.
      if (busyNow.current) return;
      const n = rf.getInternalNode(id);
      const el = box.current;
      if (!n || !el) return;
      const vp = rf.getViewport();
      const w = n.measured.width ?? 0;
      const h = n.measured.height ?? 0;
      const x = n.internals.positionAbsolute.x * vp.zoom + vp.x;
      const y = n.internals.positionAbsolute.y * vp.zoom + vp.y;
      const inside =
        x >= 0 && y >= 0 && x + w * vp.zoom <= el.clientWidth && y + h * vp.zoom <= el.clientHeight;
      if (!inside)
        void rf.setCenter(
          n.internals.positionAbsolute.x + w / 2,
          n.internals.positionAbsolute.y + h / 2,
          { zoom: vp.zoom, ...(reduced ? {} : glide) },
        );
    },
    [rf, reduced],
  );

  const ui = useMemo<GraphUi | null>(() => {
    if (!target) return null;
    const on = busy ? null : hovered;
    return {
      view: target.view,
      hovered: on,
      lit: on
        ? (near.get(on) ?? { nodes: new Set([on]), edges: new Set() })
        : lighting && { nodes: lighting.nodes, edges: lighting.edges },
      path: lighting?.edges ?? null,
      asked: askedSet,
      chosen,
      cards,
      hover: (id) => setHovered(id),
      // A click during a change starts the next one from where this one was going.
      activate: onActivate,
      closeFamily: onCloseFamily,
      intent: onIntent,
      reveal,
    };
  }, [
    target,
    hovered,
    busy,
    near,
    lighting,
    askedSet,
    chosen,
    cards,
    onActivate,
    onCloseFamily,
    onIntent,
    reveal,
  ]);

  const shownCaptions =
    phase === 'leaving' ? oldCaptions : phase === 'idle' || phase === 'edges' ? captions : [];

  return (
    <div
      ref={observeCanvas}
      className={styles.canvas}
      style={GEOMETRY}
      tabIndex={-1}
      data-graph-canvas=""
      data-graph-phase={phase}
      data-full={full.mode === 'window' ? 'window' : undefined}
    >
      <svg className={styles.defs} aria-hidden="true">
        <defs>
          {MARKERS.map(([id, colour]) => (
            <marker
              key={id}
              id={id}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0,1 L9,5 L0,9 z" style={{ fill: colour }} />
            </marker>
          ))}
        </defs>
      </svg>
      {ui && frame && flow && (
        <GraphUiContext.Provider value={ui}>
          <ReactFlow<GraphFlowNode>
            nodes={frame.nodes}
            edges={frame.edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            nodesDraggable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={false}
            panOnScroll
            zoomOnScroll={false}
            zoomOnDoubleClick={false}
            minZoom={MIN_ZOOM}
            maxZoom={2}
            zIndexMode="manual"
            onMoveEnd={(_, vp) => {
              const s = shown.current;
              // Kept in the layout's own coordinates (a held node may have shifted it), so it
              // still fits when the view is laid out afresh.
              if (s)
                onViewport(s.target.view, {
                  x: vp.x + s.flow.x * vp.zoom,
                  y: vp.y + s.flow.y * vp.zoom,
                  zoom: vp.zoom,
                });
            }}
            ariaLabelConfig={{ 'minimap.ariaLabel': 'Overview of the whole graph' }}
          >
            <Panel position="top-right">
              <div className={styles.controls}>
                <Button
                  variant="ghost"
                  iconOnly
                  aria-label="Zoom in"
                  icon={<Icon name="zoomIn" />}
                  onClick={() => void rf.zoomIn(reduced ? undefined : glide)}
                />
                <Button
                  variant="ghost"
                  iconOnly
                  aria-label="Zoom out"
                  icon={<Icon name="zoomOut" />}
                  onClick={() => void rf.zoomOut(reduced ? undefined : glide)}
                />
                <Button
                  variant="ghost"
                  iconOnly
                  aria-label="Fit the whole graph"
                  icon={<Icon name="fit" />}
                  onClick={() => void rf.setViewport(whole(flow), reduced ? undefined : glide)}
                />
                <span className={styles.controlsRule} aria-hidden="true" />
                <Button
                  variant="ghost"
                  iconOnly
                  aria-label={full.on ? 'Leave full screen' : 'Full screen'}
                  icon={<Icon name={full.on ? 'leaveFullScreen' : 'fullScreen'} />}
                  onClick={full.toggle}
                />
              </div>
            </Panel>
            {frame.ghost && (
              <ViewportPortal>
                <svg className={`${styles.ghost} m-graph-ghost`} aria-hidden="true">
                  {frame.ghost.map((e) =>
                    e.data ? (
                      <path
                        key={e.id}
                        d={graphEdgePath(e.data.points)}
                        className={styles.edge}
                        style={{
                          stroke: e.data.colour,
                          strokeDasharray: GRAPH_DASH[e.data.line] || undefined,
                        }}
                        markerEnd={`url(#${e.data.marker})`}
                      />
                    ) : null,
                  )}
                </svg>
              </ViewportPortal>
            )}
            {shownCaptions.length > 0 && (
              <ViewportPortal>
                {shownCaptions.map((c) => (
                  <div
                    key={`${phase === 'leaving' ? 'old' : 'new'}-${c.side}`}
                    className={`${styles.columnCaption} m-graph-caption`}
                    aria-hidden="true"
                    style={{
                      transform: `translate(${c.x}px, ${c.y}px) translate(-50%, calc(-100% - var(--space-sm)))`,
                    }}
                  >
                    {c.text}
                  </div>
                ))}
              </ViewportPortal>
            )}
            <MiniMap
              className={styles.minimap}
              pannable
              zoomable
              position="bottom-left"
              nodeColor={(n) => miniColour(n as GraphFlowNode)}
              nodeStrokeWidth={0}
            />
            {(search || aside) && (
              <Panel
                ref={panel}
                position="top-left"
                className={`${styles.searchPanel} nowheel nopan nodrag`}
              >
                {search}
                {aside}
              </Panel>
            )}
          </ReactFlow>
        </GraphUiContext.Provider>
      )}
      {status && (
        <p className={styles.status} role="status">
          {status}
        </p>
      )}
    </div>
  );
}

/** A node's colour on the mini map: its case for roles, families and signs, gold for the rest. */
function miniColour(n: GraphFlowNode): string {
  if (n.type === 'ggroup') return 'transparent';
  const g = n.data.g;
  if (g.kind === 'role' || g.kind === 'family' || g.kind === 'sign')
    return `var(--case-${g.colour}-edge)`;
  if (g.kind === 'cx' || g.kind === 'decl') return 'var(--gold-600)';
  return 'var(--gold-300)';
}
