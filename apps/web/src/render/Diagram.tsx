import {
  type AnalysisDoc,
  type Bracket,
  caseOfPosition,
  GEOMETRY,
  type Id,
  scene as layoutScene,
  type Scene,
  termLabel,
  type View,
} from '@tarkeeb/core';
import { type MouseEvent as ReactMouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useSettings } from '../app/settings.ts';
import { arcKey, buildNav, holeKey, type NavGraph } from '../editor/nav.ts';
import studio from '../styles/instruments.module.css';
import { usePhone, useTouch } from '../ui/breakpoints.ts';
import { Chip } from '../ui/Chip.tsx';
import { Icon } from '../ui/Icon.tsx';
import { DUR, useReducedMotion } from '../ui/motion.ts';
import { Tile, type TileProps } from '../ui/Tile.tsx';
import { Appear, AppearProvider, useAppear } from './appear.tsx';
import { bracketCapsPath, bracketEnds } from './bracketEnds.ts';
import { caseStyle } from './caseStyle.ts';
import styles from './Diagram.module.css';
import { setOverview, shiftVar } from './follow.ts';
import { useMeasure } from './measure.ts';
import { constructionColours, oneLabelGeometry, oneLabelScene } from './studyView.ts';
import { traceSet } from './trace.ts';
import { transliterate } from './translit.ts';
import { withTranslit, withTranslitMeasure } from './translitLayout.ts';
import { useFollow, useLabelsAndEdges, useOverview, useWidth } from './useDiagramScroll.ts';
import { type DragState, useDragMove } from './useDragMove.ts';

const ROW_NAMES: Record<Scene['rows'][number]['id'], string> = {
  words: 'Words',
  type: 'Class',
  role: 'Role',
  groups: 'Groups',
};

export interface DiagramProps {
  doc: AnalysisDoc;
  view: View;
  /** Relation types to draw (spec §15.3: off unless asked for or just drawn). */
  relations: 'all' | ReadonlySet<string>;
  /** Groups drawn folded into one tile (gap G8). */
  collapsed?: ReadonlySet<Id>;
  /** Collapse or expand a group. */
  onCollapse?: (id: Id) => void;
  /** The learner's notes and highlights (not grammar). */
  notes?: Readonly<Record<Id, { text: string; highlight: boolean }>>;
  /** Drag a part or group onto a group to move it there (Select tool); absent: no dragging. */
  onMove?: (nodeId: Id, groupId: Id, index: number) => void;
  /** Touch: a part or group held 500 ms and let go (docs/HANDOFF-mobile.md §4f: picking starts).
   * A finger drags only after that hold; before it, the finger scrolls. */
  onHold?: (nodeId: Id) => void;
  /** The cursor: a node id, `hole:<edge>` or `rel:<relation>`. It is the diagram's one Tab stop
   * (roving tabindex); the node it is on carries the selection ring. */
  selected?: Id | null;
  /** Nodes in the selection (visual mode, Shift/Ctrl-clicks, the Group tool). */
  picked?: readonly Id[];
  /** First click of the Relate tool. */
  pending?: Id | null;
  /** Leaf ids that are in a vocab bank (the small ink dot). */
  inBank?: ReadonlySet<Id>;
  /** A click on a cursor node (part, group label, hole, relation label). `add`: Shift, Ctrl or ⌘
   * was held (the node joins the selection). */
  onNode?: (key: string, mods: { add: boolean }) => void;
  /** A node took focus (Tab, click): the cursor follows. */
  onNavFocus?: (key: string) => void;
  /** The cursor's node graph, after every layout (nav.ts). */
  onNav?: (g: NavGraph) => void;
  /** Jump hints on screen (`f`): node key → letters, and the letters typed so far. */
  hints?: ReadonlyMap<string, string> | null;
  hintTyped?: string;
  onRoleChip?: (id: Id) => void;
  /** A group's role label. */
  onGroupRole?: (id: Id) => void;
  /** The hole being filled (highlighted). */
  filling?: Id | null;
  /** The alternatives marker on a node reached through a choice. */
  onChoice?: (choiceId: Id) => void;
  onBackground?: () => void;
  /** The part whose label popover is open (for aria-expanded). */
  openPart?: Id | null;
  /** Reframe the cursor on entering Group picking. */
  picking?: boolean;
  /** The group whose popover is open (for aria-expanded). */
  openGroup?: Id | null;
}

/**
 * Brackets and arcs are hidden while the words move to new places (split, insert, erase and their
 * undo), then fade in at their final positions, so they are never seen stretched (§5e F). `key`
 * holds the words' places; `instant`: they jumped (a resize, the other geometry), nothing glides.
 */
function useRelayout(key: string, instant: boolean): boolean {
  const reduced = useReducedMotion();
  const last = useRef(key);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (!key) return;
    if (!last.current) {
      last.current = key;
      return;
    }
    if (key === last.current) return;
    last.current = key;
    if (reduced || instant) return;
    setMoving(true);
    const t = window.setTimeout(() => setMoving(false), DUR.moderate);
    return () => window.clearTimeout(t);
  }, [key, reduced, instant]);
  return moving;
}

/** The tarkīb diagram (spec §15): words, then bracketed groups bottom-up, relation arcs above.
 * On a phone, upright or on its side, it uses the compact geometry (docs/HANDOFF-mobile.md §3c;
 * frame M draws it on its side too): `usePhone()`, as the phone chrome, so a short window with a
 * mouse keeps today's tiles. */
export function Diagram(props: DiagramProps) {
  const measured = useMeasure(usePhone() ? 'compact' : 'standard');
  return <DiagramBody {...props} measured={measured} />;
}

/** Room the alternatives marker (before a group's label) and its collapse button (after it)
 * take, for keeping a bracket's labels on screen (3d). */
const LABEL_SIDE = { before: 32, after: 32 };
const NONE: ReadonlySet<Id> = new Set();

function DiagramBody({
  doc,
  view,
  relations,
  collapsed,
  onCollapse,
  onMove,
  onHold,
  notes,
  selected = null,
  picked = [],
  pending = null,
  inBank,
  onNode,
  onNavFocus,
  onNav,
  hints = null,
  hintTyped = '',
  onRoleChip,
  onGroupRole,
  filling = null,
  onChoice,
  onBackground,
  openPart = null,
  openGroup = null,
  picking = false,
  measured,
}: DiagramProps & { measured: ReturnType<typeof useMeasure> }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  // The scroller's width is the drawing's minimum (3a): a short sentence is centred in what shows.
  const viewWidth = useWidth(scroller);
  // Transliteration needs a Latin line in each chip: taller rows, chips as wide as either line.
  const translit = useSettings((st) => st.transliteration);
  // One label per word and per group (studyView.ts): its own geometry, then one label per group.
  const oneLabel = useSettings((st) => st.oneLabel);
  const laid = useMemo(() => {
    if (!measured || !viewWidth) return null;
    let geometry = GEOMETRY[measured.size];
    if (translit) geometry = withTranslit(geometry);
    if (oneLabel) geometry = oneLabelGeometry(geometry);
    const raw = layoutScene(
      doc,
      translit ? withTranslitMeasure(measured.measure, measured.size) : measured.measure,
      view,
      { relations, collapsed, geometry, minWidth: viewWidth },
    );
    return oneLabel ? oneLabelScene(raw) : { S: raw, roleLabelled: new Set<Id>() };
  }, [doc, measured, view, relations, collapsed, viewWidth, translit, oneLabel]);
  const S = laid?.S ?? null;
  const nav = useMemo(() => (S ? buildNav(S, view) : null), [S, view]);
  useEffect(() => {
    if (nav) onNav?.(nav);
  }, [nav, onNav]);

  // The words' places, relative to the drawing's centre: a resize (the minimum width) or the other
  // geometry set moves them without a relayout, so they jump instead of gliding.
  const places = S
    ? `${S.geo.name}|${S.tiles.map((p) => `${p.nodeId}:${p.x - S.width / 2}:${p.width}`).join('|')}`
    : '';
  const shape = useRef<{ geo: string; places: string; width: number } | null>(null);
  const before = shape.current;
  const instant =
    !!S &&
    !!before &&
    (before.geo !== S.geo.name || (before.places === places && before.width !== S.width));
  useEffect(() => {
    if (S) shape.current = { geo: S.geo.name, places, width: S.width };
  });
  const moving = useRelayout(places, instant);
  const { drag, lifted, handlers } = useDragMove(S, view, hostRef, onMove, onHold);

  // Phones and touch follow the cursor and fade the edges (no scrollbar there). The overview's
  // button is at the card header's end (render/OverviewToggle.tsx, mobile §3a).
  const touch = useTouch();
  const compact = S?.geo.name === 'compact';
  const follows = compact || touch;
  const backTo = useRef<string | null>(null);
  const { zoom } = useOverview({ scroller, S, nav, selected, viewWidth, backTo });
  const zoomed = zoom.phase !== 'off';
  useFollow({
    scroller,
    S,
    nav,
    selected,
    docId: doc.id,
    follows,
    picking,
    frozen: zoomed,
    instant,
  });
  useLabelsAndEdges({
    frame: frameRef,
    scroller,
    host: hostRef,
    S,
    side: LABEL_SIDE,
    overview: zoomed,
  });

  const body = S ? (
    <DiagramScene
      S={S}
      roleLabelled={laid?.roleLabelled ?? NONE}
      oneLabel={oneLabel}
      hostRef={hostRef}
      zoom={zoom}
      viewWidth={viewWidth}
      moving={moving}
      instant={instant}
      drag={drag}
      lifted={lifted}
      handlers={handlers}
      nav={nav}
      backTo={backTo}
      {...{
        onCollapse,
        notes,
        selected,
        picked,
        pending,
        inBank,
        onNode,
        onNavFocus,
        hints,
        hintTyped,
        onRoleChip,
        onGroupRole,
        filling,
        onChoice,
        onBackground,
        openPart,
        openGroup,
      }}
    />
  ) : null;
  const height = S?.height ?? 0;
  const k = S ? Math.min(1, viewWidth / S.width) : 1;

  // Nothing animates until the first real layout has been shown (the words mount with it).
  return (
    <AppearProvider ready={S !== null}>
      <div
        ref={frameRef}
        className={styles.frame}
        data-follow={follows ? '' : undefined}
        data-zoom={zoom.phase}
      >
        <div className={styles.view}>
          {/* biome-ignore lint/a11y/noStaticElementInteractions: preserve the press on a descendant button; the scroller itself is not a control. */}
          <div
            ref={scroller}
            className={`${styles.scroller} ${zoomed ? 'm-grow' : ''}`}
            data-diagram-scroller=""
            aria-busy={S ? undefined : true}
            style={
              zoomed
                ? {
                    height: zoom.phase === 'in' ? Math.ceil(height * k) : height,
                    overflowX: 'hidden',
                  }
                : undefined
            }
            onMouseDown={(e) => {
              // On touch, focus can move the cursor between pointerup and the synthesized
              // click. Following it then pans a half-visible tile out from under the tap.
              // In picking mode, move focus when the click actually picks the member.
              if (picking && (e.target as Element).closest('[data-nav]')) e.preventDefault();
            }}
            // The host always grows to fit the drawing. A vertical offset left by focus during
            // a height transition would hide the words.
            onScroll={(e) => {
              if (e.currentTarget.scrollTop) e.currentTarget.scrollTop = 0;
            }}
          >
            {body}
          </div>
          {S && follows && (
            <>
              <span
                aria-hidden="true"
                className={`${styles.fade} ${styles.fadeLeft}`}
                style={{ width: S.geo.edgeFade }}
              />
              <span
                aria-hidden="true"
                className={`${styles.fade} ${styles.fadeRight}`}
                style={{ width: S.geo.edgeFade }}
              />
            </>
          )}
        </div>
      </div>
    </AppearProvider>
  );
}

type SceneProps = Omit<
  DiagramProps,
  | 'doc'
  | 'view'
  | 'relations'
  | 'collapsed'
  | 'onMove'
  | 'onHold'
  | 'onNav'
  | 'selected'
  | 'picked'
  | 'pending'
> & {
  S: Scene;
  /** Groups whose one label is their role (studyView.ts): drawn as a role chip. */
  roleLabelled: ReadonlySet<Id>;
  /** One label per word: the class row is gone, the word's bracket sits under it. */
  oneLabel: boolean;
  hostRef: React.RefObject<HTMLDivElement | null>;
  zoom: ReturnType<typeof useOverview>['zoom'];
  viewWidth: number;
  moving: boolean;
  instant: boolean;
  drag: DragState | null;
  /** A word lifted by press and hold (scale and shadow, mobile §5 row 48). */
  lifted: Id | null;
  handlers: ReturnType<typeof useDragMove>['handlers'];
  nav: NavGraph | null;
  backTo: React.RefObject<string | null>;
  selected: Id | null;
  picked: readonly Id[];
  pending: Id | null;
};

/** The drawing itself, in host coordinates. */
function DiagramScene({
  S,
  roleLabelled,
  oneLabel,
  hostRef,
  zoom,
  viewWidth,
  moving,
  instant,
  drag,
  lifted,
  handlers,
  nav,
  backTo,
  onCollapse,
  notes,
  selected,
  picked,
  pending,
  inBank,
  onNode,
  onNavFocus,
  hints = null,
  hintTyped = '',
  onRoleChip,
  onGroupRole,
  filling = null,
  onChoice,
  onBackground,
  openPart = null,
  openGroup = null,
}: SceneProps) {
  const G = S.geo;
  const touch = useTouch();
  const height = S.height;
  // Columns end at the tile until class/role rows exist, then at the case bar (the label
  // popover anchors to the column, so it rides down as layers are added).
  const columnHeight = S.rows.some((r) => r.id === 'type' || r.id === 'role')
    ? G.barY + G.barHeight
    : G.tileY + G.tileHeight;
  const zoomed = zoom.phase !== 'off';
  const k = Math.min(1, viewWidth / S.width);
  const hostTransform =
    zoom.phase === 'pre'
      ? `translateX(${-zoom.left}px)`
      : zoom.phase === 'in'
        ? `scale(${k})`
        : zoom.phase === 'out'
          ? `translateX(${-zoom.to}px)`
          : undefined;
  // Each bracket's labels shift by their own custom property (3d; set by useLabelsAndEdges).
  const bracketIndex = new Map(S.brackets.map((b, i) => [b.nodeId, i]));
  const shift = (id: Id) => {
    const i = bracketIndex.get(id);
    return i === undefined ? '0px' : `var(${shiftVar(i)}, 0px)`;
  };
  // A drop to a group follows its sliding label. Drops to words stay fixed.
  const dropStyle = (id: Id) => {
    const dx = shift(id);
    return dx === '0px' ? undefined : { transform: `translateX(${dx})` };
  };
  // In the overview a tap goes back to full size at that word, the cursor with it. A long sentence's
  // words are a few pixels wide there, so a tap between them takes the word nearest across.
  const onZoomedClick = (e: ReactMouseEvent) => {
    if (zoom.phase !== 'in') return;
    e.preventDefault();
    e.stopPropagation();
    const target = e.target as Element;
    const host = hostRef.current;
    const nearest = () => {
      if (!host || !S.tiles.length) return null;
      const x = (e.clientX - host.getBoundingClientRect().left) / k;
      const t = S.tiles.reduce((a, b) => (Math.abs(b.centre - x) < Math.abs(a.centre - x) ? b : a));
      return host.querySelector<HTMLElement>(`[data-nav="${CSS.escape(t.nodeId)}"]`);
    };
    const el =
      target.closest<HTMLElement>('[data-nav]') ??
      target.closest('[data-part-column]')?.querySelector<HTMLElement>('[data-nav]') ??
      nearest();
    const key = el?.getAttribute('data-nav') ?? null;
    if (el && key) {
      el.focus({ preventScroll: true });
      onNavFocus?.(key);
    }
    backTo.current = key;
    setOverview(false);
  };
  const isPicked = (id: Id) => picked.includes(id);
  const showGroupColours = useSettings((st) => st.groupColours);
  const translit = useSettings((st) => st.transliteration);
  // Colour by construction (studyView.ts): a part wears its group's colour instead of its case.
  const colours = useMemo(
    () => (showGroupColours ? constructionColours(S) : null),
    [S, showGroupColours],
  );
  const toneOf = (id: Id) => colours?.of(id);
  // Hover to trace (trace.ts): a mouse over a word or group lights its chain and fades the rest.
  // Not while a label popover is open or something is dragged, and never for a finger.
  const [hover, setHover] = useState<Id | null>(null);
  const tracing = hover && !drag && !openPart && !openGroup && !zoomed ? hover : null;
  const lit = useMemo(() => (tracing ? traceSet(S, tracing) : null), [S, tracing]);
  const dim = (id: Id) => (lit && !lit.has(id) ? '' : undefined);
  const traceProps = (id: Id) => ({
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType !== 'touch') setHover(id);
    },
    onPointerLeave: () => setHover((h) => (h === id ? null : h)),
  });
  const fingerDown = useRef(false);
  // Roving tabindex: the cursor's node is the diagram's one Tab stop (the first part without one).
  const tabStop = selected && nav?.byKey.has(selected) ? selected : (nav?.order[0] ?? null);
  const navProps = (key: string) => ({
    'data-nav': key,
    tabIndex: key === tabStop ? 0 : -1,
    onFocus: () => onNavFocus?.(key),
  });
  const mods = (e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => ({
    add: e.shiftKey || e.ctrlKey || e.metaKey,
  });

  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: a drawing surface whose nodes are one Tab stop, not a form group. */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: a tap on the background deselects; Esc does it from the keys. */}
      <div
        ref={hostRef}
        className={`${styles.host} m-grow ${zoom.phase === 'in' || zoom.phase === 'out' ? styles.zooming : ''}`}
        data-testid="diagram-host"
        role="group"
        aria-label={
          touch
            ? 'Diagram. Tap a word to label it; press and hold a word to pick words for a group.'
            : 'Diagram. Arrow keys or h j k l move; Enter labels; ? lists the keys.'
        }
        data-dragging={drag ? '' : undefined}
        data-tracing={lit ? '' : undefined}
        data-compact={G.name === 'compact' ? '' : undefined}
        data-instant={instant ? '' : undefined}
        data-overview={zoomed ? '' : undefined}
        style={{ width: S.width, height, transform: hostTransform }}
        {...(zoomed ? {} : handlers)}
        onClickCapture={zoomed ? onZoomedClick : handlers.onClickCapture}
        onPointerDown={(e) => {
          if (zoomed) return;
          // A finger on the background may be starting a scroll: only its tap (click) counts.
          fingerDown.current = e.pointerType === 'touch';
          if (e.target === e.currentTarget && !fingerDown.current) onBackground?.();
          handlers.onPointerDown(e);
        }}
        onClick={(e) => {
          if (!zoomed && fingerDown.current && e.target === e.currentTarget) onBackground?.();
        }}
        // A long press on a word lifts it: no context menu on the drawing.
        onContextMenu={(e) => {
          if (fingerDown.current) e.preventDefault();
        }}
      >
        {S.tints.map((g) => (
          <Appear
            key={`w${g.wordIndex}`}
            as="div"
            cls="m-fade"
            aria-hidden="true"
            className={`${styles.group} m-move`}
            style={{
              transform: `translateX(${g.x}px)`,
              top: g.y,
              width: g.width,
              height: g.height,
            }}
          />
        ))}

        {G.rowLabels &&
          S.rows.map((r) => (
            <Appear
              key={r.id}
              as="div"
              cls="m-rise"
              aria-hidden="true"
              className={styles.rowLabel}
              style={{ top: r.y }}
            >
              {ROW_NAMES[r.id]}
            </Appear>
          ))}

        <div
          key={moving ? 'moving' : 'still'}
          className={`${styles.links} ${moving ? styles.linksMoving : 'm-fade'}`}
        >
          <svg
            className={styles.svg}
            width={S.width}
            height={height}
            viewBox={`0 0 ${S.width} ${height}`}
            aria-hidden="true"
          >
            {S.brackets.map((b) => (
              <Appear
                key={b.nodeId}
                as="g"
                cls="m-fade"
                data-dim={dim(b.nodeId)}
                style={{
                  stroke: colours
                    ? (toneOf(b.nodeId) ?? 'var(--link-neutral)')
                    : caseStyle(caseOfPosition(b.position)).stroke,
                }}
              >
                {b.pieces.map((p) => (
                  <line
                    key={`${p.x1}-${p.x2}`}
                    x1={p.x1}
                    x2={p.x2}
                    y1={b.y}
                    y2={b.y}
                    className={p.dashed ? styles.gap : undefined}
                  />
                ))}
                {b.drops.map((d) => (
                  <line
                    key={d.nodeId}
                    x1={d.x}
                    x2={d.x}
                    y1={d.y1 + 4}
                    y2={d.y2}
                    style={dropStyle(d.nodeId)}
                  />
                ))}
                <BracketCaps b={b} geo={G} />
              </Appear>
            ))}
            {S.arcs.map((a) => (
              <Appear key={a.relationId} as="path" cls="m-fade" d={a.d} className={styles.arc} />
            ))}
          </svg>

          {S.brackets.map((b) => (
            <BracketLabels
              key={b.nodeId}
              b={b}
              selected={selected === b.nodeId}
              cursor={selected}
              picked={isPicked(b.nodeId)}
              pending={pending === b.nodeId}
              open={openGroup === b.nodeId}
              onNode={onNode ? (key, e) => onNode(key, mods(e)) : undefined}
              navProps={navProps}
              onGroupRole={onGroupRole}
              onChoice={onChoice}
              onCollapse={onCollapse}
              note={notes?.[b.nodeId]}
              filling={filling}
              shift={shift(b.nodeId)}
              colour={toneOf(b.nodeId)}
              asRole={roleLabelled.has(b.nodeId)}
              translit={translit}
              dim={dim(b.nodeId) !== undefined}
              trace={traceProps(b.nodeId)}
            />
          ))}

          {S.arcs.map((a) => {
            const { x, y, width, height } = a.label;
            const style = { left: x, top: y, width, height };
            const key = arcKey(a.relationId);
            return onNode ? (
              <Appear
                key={a.relationId}
                as="button"
                cls="m-fade"
                type="button"
                lang="ar"
                dir="rtl"
                className={`${styles.arcLabel} ${selected === key ? studio.cursor : ''} m-state m-press`}
                style={style}
                data-relation={a.relationId}
                data-cursor={selected === key ? '' : undefined}
                aria-label={`Relation ${a.label.text}`}
                {...navProps(key)}
                onClick={(e: React.MouseEvent) => onNode(key, mods(e))}
              >
                {a.label.text}
              </Appear>
            ) : (
              <Appear
                key={a.relationId}
                as="div"
                cls="m-fade"
                lang="ar"
                dir="rtl"
                className={styles.arcLabel}
                style={style}
                data-relation={a.relationId}
              >
                {a.label.text}
              </Appear>
            );
          })}
        </div>

        {S.tiles.map((p) => {
          const c = caseOfPosition(p.position);
          const cs = caseStyle(c);
          const showCaseEdge = c !== 'none' || !!p.roleLabel;
          // Colour by construction: the part wears its group's colour; the word stays ink.
          const tone = toneOf(p.nodeId);
          const edge = colours
            ? (tone ?? 'var(--structure-edge)')
            : showCaseEdge
              ? cs.edge
              : undefined;
          // One label per word: the role, or the type while there is no role yet.
          const onlyClass = oneLabel && !p.roleLabel && !!p.classLabel;
          const barWidth = p.width - 2 * G.barInset;
          const roleChip = p.roleLabel ? (
            <Chip kind="role" case={c} tone={tone} style={{ height: G.roleHeight }}>
              <Dual text={p.roleLabel} on={translit} />
            </Chip>
          ) : onlyClass ? (
            <Chip
              kind={p.kind === 'group' ? 'construction' : 'type'}
              style={{ height: G.roleHeight }}
            >
              <Dual text={p.classLabel} on={translit} />
            </Chip>
          ) : p.rolePlaceholder ? (
            <Chip kind="rolePlaceholder" style={{ height: G.roleHeight }}>
              {'الدور؟'}
            </Chip>
          ) : null;
          // A changed role re-keys the chip, so it lands again (§5d row 9).
          const chipKey = p.roleLabel || (onlyClass ? `class:${p.classLabel}` : 'placeholder');
          // A collapsed group is one tile that acts as its group (label popover, role, tools).
          const folded = p.kind === 'group';
          const onTile = onNode;
          const onChip = folded ? onGroupRole : onRoleChip;
          return (
            <Appear
              key={p.nodeId}
              as="div"
              cls="m-fade"
              data-part-column={p.nodeId}
              data-dim={dim(p.nodeId)}
              {...traceProps(p.nodeId)}
              className={`${styles.part} m-move`}
              style={{
                transform: `translate(${p.x}px, ${S.top}px)`,
                width: p.width,
                height: columnHeight,
              }}
            >
              <NewTile
                className={`${styles.tile} m-tile m-press`}
                style={{ top: G.tileY, width: p.width }}
                edge={edge}
                textColour={colours ? 'var(--text-ink)' : cs.text}
                labelled={p.done}
                typed={!!p.classLabel}
                selected={selected === p.nodeId}
                picked={isPicked(p.nodeId)}
                pending={pending === p.nodeId}
                hiddenWord={p.kind === 'implicit'}
                inBank={inBank?.has(p.nodeId)}
                highlight={notes?.[p.nodeId]?.highlight}
                noted={!!notes?.[p.nodeId]?.text}
                title={
                  [p.restored && `Restored: ${p.restored}`, notes?.[p.nodeId]?.text]
                    .filter(Boolean)
                    .join('\n') || undefined
                }
                aria-label={[
                  folded ? `Collapsed group ${p.text}` : p.text,
                  p.restored && `restored ${p.restored}`,
                  p.classLabel,
                  p.roleLabel,
                  p.leftOut && 'left out',
                  notes?.[p.nodeId]?.text && 'has a note',
                  // Picked for a group: aria-pressed already says so; the name says it too (§4k).
                  isPicked(p.nodeId) && 'picked',
                ]
                  .filter(Boolean)
                  .join(', ')}
                {...(folded
                  ? { 'data-group-label': p.nodeId, 'data-collapsed': '' }
                  : {
                      'data-part-id': p.nodeId,
                      'data-word-index': p.kind === 'leaf' ? p.wordIndex : undefined,
                    })}
                data-lifted={lifted === p.nodeId ? '' : undefined}
                aria-haspopup={onTile ? 'dialog' : undefined}
                aria-expanded={onTile ? (folded ? openGroup : openPart) === p.nodeId : undefined}
                {...navProps(p.nodeId)}
                onClick={onTile ? (e) => onTile(p.nodeId, mods(e)) : undefined}
              >
                {p.text}
              </NewTile>
              {folded && onCollapse && (
                <button
                  type="button"
                  tabIndex={-1}
                  className={`${styles.fold} ${styles.unfold} m-state m-press`}
                  style={{ top: G.tileY - 10 }}
                  aria-label={`Expand group ${p.classLabel}`}
                  title="Expand the group (-)"
                  onClick={() => onCollapse(p.nodeId)}
                >
                  <Icon name="expand" size={12} strokeWidth={2.25} />
                </button>
              )}
              {p.choiceId && <AltMarker choiceId={p.choiceId} onChoice={onChoice} />}
              {p.classLabel && !oneLabel && (
                <Appear as="span" cls="m-rise" className={styles.slot} style={{ top: G.typeY }}>
                  <Chip kind={folded ? 'construction' : 'type'} style={{ height: G.typeHeight }}>
                    <Dual text={p.classLabel} on={translit} />
                  </Chip>
                </Appear>
              )}
              {roleChip &&
                (onChip ? (
                  <Appear
                    key={chipKey}
                    as="button"
                    cls={p.roleLabel ? 'm-land' : 'm-rise'}
                    type="button"
                    tabIndex={-1}
                    className={`${styles.chipButton} m-press`}
                    style={{ top: G.roleY }}
                    aria-label={`Role for ${p.text}: ${p.roleLabel || 'not set'}`}
                    onClick={() => onChip(p.nodeId)}
                  >
                    {roleChip}
                  </Appear>
                ) : (
                  <Appear
                    key={chipKey}
                    as="span"
                    cls={p.roleLabel ? 'm-land' : 'm-rise'}
                    className={styles.chipSlot}
                    style={{ top: G.roleY }}
                  >
                    {roleChip}
                  </Appear>
                ))}
              {(p.roleLabel || p.classLabel) && (
                <Appear
                  as="span"
                  cls="m-rise"
                  aria-hidden="true"
                  className={oneLabel ? styles.wordBracket : styles.bar}
                  style={
                    oneLabel
                      ? {
                          top: G.barY,
                          width: barWidth,
                          height: G.barHeight,
                          borderColor: colours
                            ? (tone ?? 'var(--structure-edge)')
                            : showCaseEdge
                              ? cs.stroke
                              : 'var(--structure-edge)',
                        }
                      : {
                          top: G.barY,
                          width: barWidth,
                          height: G.barHeight,
                          background: colours
                            ? (tone ?? 'var(--structure-edge)')
                            : showCaseEdge
                              ? cs.stroke
                              : 'var(--structure-edge)',
                        }
                  }
                />
              )}
            </Appear>
          );
        })}

        {drag && <DragLayer S={S} drag={drag} />}

        {hints && nav && <HintLayer nav={nav} hints={hints} typed={hintTyped} shift={shift} />}

        <ul className="visually-hidden">
          {S.brackets.map((b) => (
            <li key={b.nodeId} lang="ar">
              {`${b.label.text}${b.role ? `: ${b.role.text}` : ''}`}
            </li>
          ))}
          {S.arcs.map((a) => (
            <li key={a.relationId} lang="ar">
              {termLabel(a.type)}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/** An Arabic label with its Latin reading under it (translit.ts), when that is on and known. The
 * Latin is for the eye only: the controls' names stay the Arabic. */
function Dual({ text, on }: { text: string; on: boolean }) {
  const lat = on ? transliterate(text) : null;
  if (!lat) return <>{text}</>;
  return (
    <span className={styles.dual}>
      <span>{text}</span>
      <span className={styles.latin} lang="en-Latn" dir="ltr" aria-hidden="true" data-latin="">
        {lat}
      </span>
    </span>
  );
}

/** Upturned ends on a bracket line, so where a group starts and stops is plain (bracketEnds.ts). */
function BracketCaps({ b, geo }: { b: Bracket; geo: Scene['geo'] }) {
  const ends = bracketEnds(b, geo);
  return ends ? (
    <path d={bracketCapsPath(ends)} className={styles.bracketCap} data-bracket-cap="" />
  ) : null;
}

function AltMarker({
  choiceId,
  onChoice,
}: {
  choiceId: Id;
  onChoice: ((id: Id) => void) | undefined;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`${styles.alt} m-press`}
      title="Has alternative analyses"
      aria-label="Alternative analyses"
      data-choice={choiceId}
      onClick={() => onChoice?.(choiceId)}
    >
      <Icon name="alternatives" size={14} strokeWidth={2} />
    </button>
  );
}

/** While dragging: the target group's bracket glows, a caret marks where the node will go, and a
 * ghost chip follows the pointer. */
function DragLayer({ S, drag }: { S: Scene; drag: DragState }) {
  const target = drag.target ? S.brackets.find((b) => b.nodeId === drag.target?.groupId) : null;
  return (
    <>
      {target && (
        <div
          aria-hidden="true"
          className={styles.dropZone}
          style={{
            left: Math.min(target.x1, target.label.x) - 8,
            top: target.y - 24,
            width:
              Math.max(target.x2, target.label.x + target.label.width) -
              Math.min(target.x1, target.label.x) +
              16,
            height: target.anchor.y - target.y + 32,
          }}
        />
      )}
      <div
        aria-hidden="true"
        lang="ar"
        className={styles.ghost}
        style={{ left: drag.x + 12, top: drag.y + 12 }}
      >
        {drag.text}
      </div>
      <div role="status" className="visually-hidden">
        {target ? `Drop to move into ${target.label.text}` : 'Not over a group'}
      </div>
    </>
  );
}

type ClickMods = { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean };

function BracketLabels({
  b,
  selected,
  cursor,
  picked,
  pending,
  open,
  onNode,
  navProps,
  onGroupRole,
  onChoice,
  onCollapse,
  note,
  filling,
  shift,
  colour,
  asRole = false,
  translit = false,
  dim = false,
  trace,
}: {
  b: Bracket;
  selected: boolean;
  cursor: string | null;
  picked: boolean;
  pending: boolean;
  open: boolean;
  onNode: ((key: string, e: ClickMods) => void) | undefined;
  navProps: (key: string) => object;
  onGroupRole: ((id: Id) => void) | undefined;
  onChoice: ((id: Id) => void) | undefined;
  onCollapse: ((id: Id) => void) | undefined;
  note: { text: string; highlight: boolean } | undefined;
  filling: Id | null;
  /** How far the labels slid to stay on screen (a CSS length; 3d). */
  shift: string;
  /** The colour of the construction this group is part of (studyView.ts), when colouring by group. */
  colour?: string;
  /** One label per group: the label is the group's role, drawn as a role chip. */
  asRole?: boolean;
  /** Show the Latin line under the Arabic labels. */
  translit?: boolean;
  /** Faded: another node is being traced and this group is not on its chain. */
  dim?: boolean;
  /** Pointer handlers that trace this group on hover. */
  trace?: {
    onPointerEnter: (e: React.PointerEvent) => void;
    onPointerLeave: () => void;
  };
}) {
  const c = caseOfPosition(b.position);
  const at = (x: number) => `calc(${x}px + ${shift})`;
  const box = {
    left: at(b.label.x),
    top: b.label.y,
    width: b.label.width,
    height: b.label.height,
    ...(colour ? { '--group-colour': colour } : {}),
  } as React.CSSProperties;
  const middle = b.label.y + b.label.height / 2;
  const labelContent = asRole ? (
    <Chip kind="role" case={c} tone={colour} style={{ width: '100%', height: '100%' }}>
      <Dual text={b.label.text} on={translit} />
    </Chip>
  ) : (
    <Dual text={b.label.text} on={translit} />
  );
  const cls = [
    styles.groupLabel,
    asRole && styles.groupLabelRole,
    b.untyped && !asRole && styles.groupUntyped,
    selected && studio.cursor,
    note?.highlight && styles.groupHighlight,
    note?.text && styles.groupNoted,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <>
      {onNode ? (
        <button
          type="button"
          lang="ar"
          dir="rtl"
          {...navProps(b.nodeId)}
          data-group-label={b.nodeId}
          data-x1={b.x1}
          data-x2={b.x2}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-pressed={selected || picked}
          data-cursor={selected ? '' : undefined}
          data-picked={picked ? '' : undefined}
          data-pending={pending ? '' : undefined}
          data-group-colour={colour && !asRole ? '' : undefined}
          data-dim={dim ? '' : undefined}
          {...trace}
          aria-label={`Group ${b.label.text}${b.role ? `, ${b.role.text}` : ''}${b.discontinuous ? ', split' : ''}${note?.text ? ', has a note' : ''}${picked ? ', picked' : ''}`}
          className={`${cls} m-state m-press`}
          style={box}
          title={note?.text || undefined}
          onClick={(e) => onNode(b.nodeId, e)}
        >
          {labelContent}
          {picked && (
            <span className={studio.pickMark} aria-hidden="true" data-pick-mark="">
              <Icon name="check" size={12} strokeWidth={2.5} />
            </span>
          )}
          {pending && <span className={studio.sourceMark} aria-hidden="true" data-source-mark="" />}
        </button>
      ) : (
        <div
          lang="ar"
          dir="rtl"
          data-group-label={b.nodeId}
          data-group-colour={colour && !asRole ? '' : undefined}
          data-dim={dim ? '' : undefined}
          {...trace}
          className={cls}
          style={box}
        >
          {labelContent}
        </div>
      )}
      {onCollapse && (
        <button
          type="button"
          tabIndex={-1}
          data-dim={dim ? '' : undefined}
          className={`${styles.fold} ${styles.groupFold} m-state m-press`}
          style={{ left: at(b.label.x + b.label.width + 8), top: middle }}
          aria-label={`Collapse group ${b.label.text}`}
          title="Collapse the group into one tile (-)"
          onClick={() => onCollapse(b.nodeId)}
        >
          <Icon name="collapse" size={12} strokeWidth={2.25} />
        </button>
      )}
      {b.holes.map((h) => (
        <button
          key={h.edgeId}
          type="button"
          lang="ar"
          dir="rtl"
          data-hole={h.edgeId}
          data-dim={dim ? '' : undefined}
          {...navProps(holeKey(h.edgeId))}
          data-cursor={cursor === holeKey(h.edgeId) ? '' : undefined}
          aria-pressed={filling === h.edgeId}
          aria-label={`Empty slot: ${h.text}`}
          title="An empty slot: click it (or Enter), then the part or group that fills it"
          className={`${styles.hole} ${cursor === holeKey(h.edgeId) ? studio.cursor : ''} m-state m-press`}
          style={{ left: at(h.x), top: h.y, width: h.width, height: h.height }}
          onClick={(e) => onNode?.(holeKey(h.edgeId), e)}
        >
          {h.text}
          {filling === h.edgeId && (
            <span className={studio.sourceMark} aria-hidden="true" data-source-mark="" />
          )}
        </button>
      ))}
      {b.choiceId && (
        <span
          className={styles.altSlot}
          style={{
            left: at(Math.min(b.label.x, ...b.holes.map((h) => h.x)) - LABEL_SIDE.before),
            top: middle,
          }}
        >
          <AltMarker choiceId={b.choiceId} onChoice={onChoice} />
        </span>
      )}
      {b.role &&
        (onGroupRole ? (
          <button
            type="button"
            tabIndex={-1}
            data-dim={dim ? '' : undefined}
            {...trace}
            className={`${styles.chipButton} ${styles.groupRole} m-press`}
            style={{ left: at(b.role.x), top: b.role.y, width: b.role.width }}
            aria-label={`Role of the group ${b.label.text}: ${b.role.text}`}
            onClick={() => onGroupRole(b.nodeId)}
          >
            <Chip
              kind="role"
              case={c}
              tone={colour}
              style={{ width: '100%', height: b.role.height }}
            >
              <Dual text={b.role.text} on={translit} />
            </Chip>
          </button>
        ) : (
          <span
            data-dim={dim ? '' : undefined}
            className={`${styles.chipSlot} ${styles.groupRole}`}
            style={{ left: at(b.role.x), top: b.role.y, width: b.role.width }}
          >
            <Chip
              kind="role"
              case={c}
              tone={colour}
              style={{ width: '100%', height: b.role.height }}
            >
              <Dual text={b.role.text} on={translit} />
            </Chip>
          </span>
        ))}
    </>
  );
}

/** Jump hints (`f`): the letters to type, over each node. Labels that no longer match what has
 * been typed drop out; the typed part is dimmed. They fade in; the Arabic under them never moves. */
function HintLayer({
  nav,
  hints,
  typed,
  shift,
}: {
  nav: NavGraph;
  hints: ReadonlyMap<string, string>;
  typed: string;
  /** A group label's slide (3d): its hint goes with it. */
  shift: (id: Id) => string;
}) {
  return (
    <div aria-hidden="true" className={styles.hints}>
      {nav.nodes.map((n) => {
        const label = hints.get(n.key);
        if (!label?.startsWith(typed)) return null;
        return (
          <span
            key={n.key}
            className={`${styles.hint} m-fade`}
            data-hint={label}
            style={{
              left: n.kind === 'group' && n.nodeId ? `calc(${n.x}px + ${shift(n.nodeId)})` : n.x,
              top: n.y,
            }}
          >
            <span className={styles.hintTyped}>{typed}</span>
            {label.slice(typed.length)}
          </span>
        );
      })}
    </div>
  );
}

/** A tile that, when it appears after the first paint, scales in 0.96 → 1 (§5d row 19). The scale
 * sits on the tile, not its column, whose transform carries the position. */
function NewTile({ className, ...rest }: TileProps) {
  const cls = useAppear('m-tile-in');
  return <Tile className={[className, cls].filter(Boolean).join(' ')} {...rest} />;
}
