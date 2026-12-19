/**
 * The tarkīb diagram (spec §15): a pure layout from a view to a scene the renderer paints.
 *
 * - Words sit at the top, right to left; each segment is a tile with its class and its role
 *   beneath, and a bar in the colour of its position (محل). Implicit nodes are dashed ghost tiles
 *   in brackets at their anchor.
 * - Every group draws a bracket under its members with drop lines to each member, its
 *   construction label under the bracket and its role in its parent under that. A group's level
 *   is 1 + its tallest child's; groups whose labels collide on a level take extra rows.
 * - Discontinuous groups: the bracket is dashed over non-members, and the group sits below every
 *   group whose span it overlaps (§15.3).
 * - Relations are arcs above the words, labelled with their type; markers show alternatives.
 * The renderer never edits the analysis and the layout never decides grammar.
 */

import { headChild, isDiscontinuous, positionOf, segmentText } from '../model/derive.ts';
import type { AnalysisDoc, CompositionNode, Id, Node, Position, Segment } from '../model/doc.ts';
import { makeView, type View, type ViewChild, type ViewSpec } from '../model/view.ts';
import { isLeftOut, isPartDone } from '../ops/edit.ts';
import {
  classOf,
  constructionOf,
  facetOf,
  findValue,
  labelOf,
  qualifierLabel,
  relationTypeOf,
  roleOf,
  TARKIB,
  termLabel,
} from '../registry/index.ts';

export interface Measure {
  /** Amiri at the tile size: a segment's text. */
  sentence: (text: string) => number;
  /** Class chip text. */
  typeChip: (text: string) => number;
  /** Role chip text. */
  roleChip: (text: string) => number;
  /** Bracket and relation labels. */
  label: (text: string) => number;
}

/**
 * The diagram's geometry: one set per width (docs/HANDOFF-mobile.md §3c). Tile widths follow
 * the same formula in both; the text sizes behind `Measure` change with the set (Amiri 40 / 32
 * on tiles, 20 / 18 on role chips; class chips and group labels stay at 16, the Arabic minimum).
 */
export interface Geometry {
  name: 'standard' | 'compact';
  sideMargin: number;
  wordGap: number;
  partGap: number;
  minPartWidth: number;
  tilePadX: number;
  chipPadX: number;
  roomPerLetter: number;
  roomOffset: number;
  wordTint: { inset: number; top: number; height: number };
  tileY: number;
  tileHeight: number;
  typeY: number;
  typeHeight: number;
  roleY: number;
  roleHeight: number;
  barY: number;
  barHeight: number;
  barInset: number;
  /** First bracket line below the bars; then one row per step. */
  bracketTop: number;
  rowStep: number;
  tick: number;
  labelGap: number;
  labelHeight: number;
  labelPadX: number;
  roleLabelGap: number;
  /** Vertical step between relation crests above the words. */
  arcLevel: number;
  arcLabelHeight: number;
  bottomPadding: number;
  bottomPaddingWordsOnly: number;
  /** The row captions (Words, Class, Role) at the left; null: not drawn (no room for them). */
  rowLabels: { words: number; type: number; role: number } | null;
  /** Paper faded in at a side that can scroll; bracket labels keep this far from that edge. */
  edgeFade: number;
}

/** Geometry (HANDOFF §6). Leave room inside label borders for Amiri's ink, not just its line box. */
const STANDARD: Geometry = {
  name: 'standard',
  sideMargin: 80,
  wordGap: 48,
  partGap: 8,
  minPartWidth: 56,
  tilePadX: 8,
  chipPadX: 8,
  roomPerLetter: 16,
  roomOffset: 40,
  wordTint: { inset: 8, top: 8, height: 96 },
  tileY: 16,
  tileHeight: 80,
  typeY: 112,
  typeHeight: 34,
  roleY: 154,
  roleHeight: 44,
  barY: 208,
  barHeight: 8,
  barInset: 8,
  bracketTop: 248,
  rowStep: 108,
  tick: 8,
  labelGap: 8,
  labelHeight: 34,
  labelPadX: 12,
  roleLabelGap: 4,
  arcLevel: 42,
  arcLabelHeight: 34,
  bottomPadding: 24,
  bottomPaddingWordsOnly: 16,
  rowLabels: { words: 48, type: 122, role: 168 },
  edgeFade: 32,
};

/** At phone width (`useCompact`): smaller tiles and tighter rows, the same formula (§3c). */
const COMPACT: Geometry = {
  ...STANDARD,
  name: 'compact',
  sideMargin: 16,
  wordGap: 32,
  wordTint: { inset: 8, top: 4, height: 80 },
  tileY: 12,
  tileHeight: 64,
  typeY: 88,
  roleY: 128,
  roleHeight: 38,
  barY: 176,
  barHeight: 6,
  bracketTop: 204,
  rowStep: 102,
  rowLabels: null,
};

/** The two geometry sets: `standard` (the default) and `compact` (phones). */
export const GEOMETRY = { standard: STANDARD, compact: COMPACT } as const;

/** The standard geometry, with the popovers' sizes. */
export const S = {
  ...STANDARD,
  /** An exported drawing (SVG) is at least this wide; the editor's is the scroller's width. */
  exportMinWidth: 960,

  /** Popovers (Labelling and Split frames): width, and caret offset from the popover's left. */
  popoverGap: 16,
  /** Label popover (docs/HANDOFF-labelling-flow.md §4b): widths per step, gap under the part. */
  labelPopover: { type: 336, role: 400, roleIsm: 456, offset: 8, viewportPadding: 16 },
  splitPopover: { width: 520, caret: 420 },
  hiddenPopover: { width: 432, caret: 216 },
  /** Settings, opened upwards from the floating gear in the workspace corner. */
  settingsPopover: { width: 336 },
  /** The Contents panel, under the book title in the toolbar (Book flow frames). */
  contentsPanel: { width: 576, offset: 12 },
  /** The Library's account menu, under its round button. */
  accountMenu: { width: 256 },
} as const;

/** The editor's geometry (diagram and popovers), under the name the web app uses. */
export const G = S;

/** Was shown on the role chip of a classified part with no role; a part may now be labelled by its
 * class alone (docs/labelling-flow-v3.md), so it is never drawn. Kept for old callers. */
export const ROLE_PLACEHOLDER = 'الدور؟';
/** Shown under the bracket of a group with no construction yet. */
export const CONSTRUCTION_PLACEHOLDER = 'التركيب؟';

/** Structural ancestors of a node in a view, nearest first. */
function ancestorsOf(view: View, id: Id): Id[] {
  const out: Id[] = [];
  for (
    let p = view.parentOf.get(id);
    p && !out.includes(p.parent.id);
    p = view.parentOf.get(p.parent.id)
  )
    out.push(p.parent.id);
  return out;
}

const ceil8 = (n: number) => Math.ceil(n / 8) * 8;
const graphemes = new Intl.Segmenter('ar', { granularity: 'grapheme' });
export const letterCount = (text: string) => [...graphemes.segment(text)].length;
const letterRoom = (g: Geometry, text: string) =>
  Math.max(0, g.roomPerLetter * letterCount(text) - g.roomOffset);

export interface Box {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Tile {
  /** Leaf or implicit node; or a collapsed group, drawn as one tile (`kind: 'group'`). */
  nodeId: Id;
  kind: 'leaf' | 'implicit' | 'group';
  segmentId?: Id;
  wordIndex: number;
  /** The edge that attaches the node (null when it has no parent in this view). */
  edgeId: Id | null;
  text: string;
  /** The segment's restored form, if set (gap G6); the tile still shows the written text. */
  restored?: string;
  x: number;
  width: number;
  centre: number;
  classLabel: string;
  classWidth: number;
  roleLabel: string;
  /** Always false since labelling flow v3 (a class alone is a finished label). */
  rolePlaceholder: boolean;
  /** The part carries what the learner chose to say (a class, a role, or left out): `isPartDone`. */
  done: boolean;
  /** Left out on purpose (attr/unlabelled): done, with nothing to say. */
  leftOut?: boolean;
  position: Position | undefined;
  /** The choice this node was reached through, if any (alternative marker). */
  choiceId?: Id;
}

export interface WordTint {
  wordIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Bracket {
  nodeId: Id;
  edgeId: Id | null;
  construction: string | null;
  level: number;
  row: number;
  y: number;
  /** Horizontal pieces of the bracket line, solid over members, dashed over gaps. */
  pieces: { x1: number; x2: number; dashed: boolean }[];
  /** Drop lines from the bracket up to each member. */
  drops: { x: number; y1: number; y2: number; nodeId: Id }[];
  label: Box;
  /** Role in the parent, under the construction label. */
  role: Box | null;
  /** Empty slots (holes) waiting to be filled, as dashed role chips beside the label (§13.2). */
  holes: (Box & { edgeId: Id })[];
  position: Position | undefined;
  untyped: boolean;
  discontinuous: boolean;
  choiceId?: Id;
  /** Horizontal extent, for hit-testing and hover. */
  x1: number;
  x2: number;
  /** The x and bottom y where this group's own parent attaches. */
  anchor: { x: number; y: number };
}

export interface Arc {
  relationId: Id;
  type: string;
  d: string;
  label: Box;
  /** Endpoints present in the drawing (stubs name abstract, context or external targets). */
  stub?: string;
}

export interface Scene {
  /** The geometry set it was laid out with: the renderer draws with the same numbers. */
  geo: Geometry;
  width: number;
  height: number;
  contentBottom: number;
  /** Vertical offset of everything below the relation band. */
  top: number;
  tints: WordTint[];
  tiles: Tile[];
  brackets: Bracket[];
  arcs: Arc[];
  rows: { id: 'words' | 'type' | 'role' | 'groups'; y: number }[];
}

export interface SceneOptions {
  /** Relation types to draw ('all' or a set); default none (spec §15.3). */
  relations?: 'all' | ReadonlySet<string>;
  /**
   * Groups folded into one tile (gap G8, view state only): the tile shows the group's words, its
   * construction in the class row and its role; nothing inside it is drawn. A collapsed group
   * inside another collapsed group is covered by the outer one.
   */
  collapsed?: ReadonlySet<Id>;
  /**
   * The drawing is at least this wide, the words centred in it: the editor passes its scroller's
   * width, so a short sentence is never off screen (phase 3a). Default 0: as wide as the words.
   */
  minWidth?: number;
  /** `GEOMETRY.standard` (default) or `GEOMETRY.compact`. */
  geometry?: Geometry;
}

/** A construction's diagram label: its template filled from the node's facets. */
export function constructionLabel(n: CompositionNode): string {
  const cx = constructionOf(n.construction);
  if (!cx) return n.construction ? termLabel(n.construction) : CONSTRUCTION_PLACEHOLDER;
  if (!cx.label) return labelOf(cx);
  return cx.label
    .replace(/\{(facet\/[a-z_]+)\}/g, (_, f: string) => {
      const v = n.facets?.[f];
      return v ? (findValue(facetOf(f)?.values, v)?.ar ?? v) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

const roleText = (c: ViewChild | undefined) => {
  if (!c?.role) return '';
  const r = roleOf(c.role);
  const base = r ? labelOf(r, TARKIB) : termLabel(c.role, TARKIB);
  const q = c.qualifiers.map((id) => qualifierLabel(id, c.role) ?? termLabel(id));
  return q.length ? `${base} ${q.join(' ')}` : base;
};

export function scene(
  doc: AnalysisDoc,
  m: Measure,
  spec: ViewSpec | View = {},
  opts: SceneOptions = {},
): Scene {
  const geo = opts.geometry ?? STANDARD;
  const view = 'resolve' in spec ? spec : makeView(doc, spec);
  const segs = Object.values(doc.segments).sort((a, b) => a.span.start - b.span.start);
  const segIndex = new Map(segs.map((s, i) => [s.id, i]));

  // ---- 1. terminals: leaves on their segments; implicit nodes at their anchors
  const leafOf = new Map<Id, Node>();
  const implicits: Node[] = [];
  for (const n of view.reached) {
    if (n.kind === 'leaf') leafOf.set(n.segmentId, n);
    if (n.kind === 'implicit') implicits.push(n);
  }
  type Slot = { node?: Node; seg?: Segment; wordIndex: number; implicit: boolean; order: number };
  const slots: Slot[] = segs.map((s, i) => ({
    node: leafOf.get(s.id),
    seg: s,
    wordIndex: s.wordIndex,
    implicit: false,
    order: i,
  }));
  const wordCount = segs.length ? Math.max(...segs.map((s) => s.wordIndex)) + 1 : 0;
  implicits.forEach((n, k) => {
    if (n.kind !== 'implicit') return;
    const a = n.anchor ? segIndex.get(n.anchor.segmentId) : undefined;
    const anchorSeg = a !== undefined ? segs[a] : undefined;
    const side = n.anchor?.side ?? 'after';
    // inside: a part of the anchor's word; before/after: a word of its own beside it.
    const wordIndex = side === 'inside' && anchorSeg ? anchorSeg.wordIndex : wordCount + 1 + k;
    const order =
      a === undefined
        ? segs.length + k
        : side === 'before'
          ? a - 0.5 + k * 0.001
          : side === 'inside'
            ? a + 0.25 + k * 0.001
            : // after: after the anchor's whole word
              Math.max(
                ...segs
                  .filter((s) => s.wordIndex === anchorSeg?.wordIndex)
                  .map((s) => segIndex.get(s.id) ?? a),
              ) +
              0.5 +
              k * 0.001;
    slots.push({ node: n, wordIndex, implicit: true, order });
  });
  slots.sort((x, y) => x.order - y.order);

  // Collapsed groups: each terminal inside one is covered by the outermost collapsed group.
  const coveredBy = new Map<Id, CompositionNode>();
  const cover = (n: Node, g: CompositionNode) => {
    if (n.kind !== 'composition') return;
    for (const c of view.children(n)) {
      if (!coveredBy.has(c.node.id)) coveredBy.set(c.node.id, g);
      cover(c.node, g);
    }
  };
  if (opts.collapsed?.size) {
    const outer = view.reached.filter(
      (n): n is CompositionNode =>
        n.kind === 'composition' &&
        !!opts.collapsed?.has(n.id) &&
        !ancestorsOf(view, n.id).some((a) => opts.collapsed?.has(a)),
    );
    for (const g of outer) cover(g, g);
  }
  const folded = new Set<Id>(); // collapsed groups drawn as a tile
  type Shown = Slot & { group?: CompositionNode; texts?: { text: string; wordIndex: number }[] };
  const shownSlots: Shown[] = [];
  for (const sl of slots) {
    const g = sl.node ? coveredBy.get(sl.node.id) : undefined;
    if (!g) {
      shownSlots.push(sl);
      continue;
    }
    const text = sl.implicit
      ? `(${sl.node?.kind === 'implicit' ? (sl.node.text ?? '∅') : ''})`
      : segmentText(doc, sl.seg as Segment);
    const first = shownSlots.find((x) => x.group?.id === g.id);
    if (first) first.texts?.push({ text, wordIndex: sl.wordIndex });
    else {
      shownSlots.push({ ...sl, node: g, group: g, texts: [{ text, wordIndex: sl.wordIndex }] });
      folded.add(g.id);
    }
  }
  const foldedText = (texts: { text: string; wordIndex: number }[]) =>
    texts
      .map((t, i) => (i > 0 && texts[i - 1]?.wordIndex !== t.wordIndex ? ' ' : '') + t.text)
      .join('');

  // Percolated position: a head word shows its group's position when its own edge has none.
  const headPosition = new Map<Id, Position>();
  const percolate = (n: Node, inherited: Position | undefined) => {
    if (n.kind !== 'composition') {
      if (inherited) headPosition.set(n.id, inherited);
      return;
    }
    const own = positionOf(view, n.id) ?? inherited;
    const h = headChild(view, n);
    for (const c of view.children(n)) percolate(c.node, c.edge.id === h?.edge.id ? own : undefined);
  };
  for (const r of view.roots) percolate(r, undefined);

  const choiceOf = (id: Id) => view.parentOf.get(id)?.child.choiceId;
  const tileData = shownSlots.map((s) => {
    const n = s.node;
    const text = s.group
      ? foldedText(s.texts ?? [])
      : s.implicit
        ? `(${n?.kind === 'implicit' ? (n.text ?? '∅') : ''})`
        : segmentText(doc, s.seg as Segment);
    const parent = n ? view.parentOf.get(n.id) : undefined;
    const cls =
      n && n.kind !== 'composition' && n.kind !== 'choice' ? classOf(n.wordClass) : undefined;
    const classLabel = s.group
      ? constructionLabel(s.group)
      : (cls?.ar ??
        (n && n.kind !== 'composition' && n.kind !== 'choice' && n.wordClass
          ? termLabel(n.wordClass)
          : ''));
    const roleLabel = roleText(parent?.child);
    const rolePlaceholder = false;
    const classWidth = classLabel ? m.typeChip(classLabel) + 2 * geo.chipPadX : 0;
    const done = s.group
      ? !!classLabel || !!roleLabel
      : !!roleLabel ||
        (!!n &&
          (n.kind === 'leaf' || n.kind === 'implicit') &&
          isPartDone({ node: n, wordClass: n.wordClass, role: parent?.child.role ?? null }));
    const width = ceil8(
      Math.max(
        geo.minPartWidth,
        m.sentence(text) + 2 * geo.tilePadX + letterRoom(geo, text),
        roleLabel ? m.roleChip(roleLabel) + 2 * geo.chipPadX : 0,
        classWidth,
      ),
    );
    const position = n ? (positionOf(view, n.id) ?? headPosition.get(n.id)) : undefined;
    return {
      s,
      n,
      text,
      classLabel,
      classWidth,
      roleLabel,
      rolePlaceholder,
      done,
      width,
      edgeId: parent?.child.edge.id ?? null,
      position,
      choiceId: n ? choiceOf(n.id) : undefined,
    };
  });

  // ---- 2. place words right to left (parts of one word touch; words are spaced)
  const runs: (typeof tileData)[] = [];
  for (const t of tileData) {
    const last = runs.at(-1);
    if (last && last[0]?.s.wordIndex === t.s.wordIndex) last.push(t);
    else runs.push([t]);
  }
  const runWidth = (r: typeof tileData) =>
    r.reduce((n, t) => n + t.width, 0) + geo.partGap * (r.length - 1);
  const content =
    runs.reduce((n, r) => n + runWidth(r), 0) + geo.wordGap * Math.max(0, runs.length - 1);

  // ---- 3. groups: which to draw, their levels, extents and rows
  const drawn = (n: Node): n is CompositionNode => {
    if (n.kind !== 'composition') return false;
    if (n.construction === 'cx/nass') return false; // the text root is not drawn
    if (n.construction) return true;
    const p = view.parentOf.get(n.id);
    // An untyped group shows once something in it is labelled: a role, or a part done by its
    // class or left out (a sentence of class-only boxes still needs its bracket to be named).
    return (
      !!p?.child.role ||
      view
        .children(n)
        .some(
          (c) =>
            !!c.role ||
            ((c.node.kind === 'leaf' || c.node.kind === 'implicit') &&
              isPartDone({ node: c.node, wordClass: c.node.wordClass, role: c.role })),
        )
    );
  };
  const hasTerminals = (n: Node): boolean =>
    n.kind === 'leaf' || n.kind === 'implicit'
      ? true
      : n.kind === 'composition' && view.children(n).some((c) => hasTerminals(c.node));
  // A group drawn needs something to bracket: a group of holes only waits until one is filled.
  const groups = view.reached.filter(
    (n): n is CompositionNode =>
      drawn(n) && hasTerminals(n) && !coveredBy.has(n.id) && !folded.has(n.id),
  );

  // Relation arcs need a band above the words; compute after x positions.
  const showRel = (type: string) =>
    opts.relations === 'all' || (opts.relations instanceof Set && opts.relations.has(type));
  const visibleRels = view.relations.filter((r) => showRel(r.type));

  // Tile x positions (top offset applied later).
  const width = Math.max(Math.floor(opts.minWidth ?? 0), content + 2 * geo.sideMargin);
  // Centred, on whole pixels (the scroller's width may be odd).
  const right = Math.round((width + content) / 2);
  const tiles: Tile[] = [];
  const tints: WordTint[] = [];
  let cursor = right;
  for (const r of runs) {
    const w = runWidth(r);
    const left = cursor - w;
    if (r.length > 1 && !r.every((t) => t.s.implicit)) {
      tints.push({
        wordIndex: r[0]?.s.wordIndex ?? 0,
        x: left - geo.wordTint.inset,
        y: geo.wordTint.top,
        width: w + 2 * geo.wordTint.inset,
        height: geo.wordTint.height,
      });
    }
    let x = cursor;
    for (const t of r) {
      x -= t.width;
      if (t.n && (t.n.kind === 'leaf' || t.n.kind === 'implicit' || t.s.group)) {
        tiles.push({
          nodeId: t.n.id,
          kind: t.s.group ? 'group' : (t.n.kind as 'leaf' | 'implicit'),
          ...(t.s.seg ? { segmentId: t.s.seg.id } : {}),
          wordIndex: t.s.wordIndex,
          edgeId: t.edgeId,
          text: t.text,
          ...(!t.s.group && t.s.seg?.restored ? { restored: t.s.seg.restored } : {}),
          x,
          width: t.width,
          centre: x + t.width / 2,
          classLabel: t.classLabel,
          classWidth: t.classWidth,
          roleLabel: t.roleLabel,
          rolePlaceholder: t.rolePlaceholder,
          done: t.done,
          ...(t.n && isLeftOut(t.n) ? { leftOut: true } : {}),
          position: t.position,
          ...(t.choiceId ? { choiceId: t.choiceId } : {}),
        });
      }
      x -= geo.partGap;
    }
    cursor = left - geo.wordGap;
  }
  const tileOf = new Map(tiles.map((t) => [t.nodeId, t]));

  // Extents of any node (from its terminals' tiles).
  const terminalTiles = (n: Node): Tile[] => {
    const own = tileOf.get(n.id);
    if (own) return [own];
    if (n.kind === 'leaf' || n.kind === 'implicit') {
      // Inside a collapsed group: stands for the group's tile.
      const g = coveredBy.get(n.id);
      const t = g ? tileOf.get(g.id) : undefined;
      return t ? [t] : [];
    }
    if (n.kind === 'composition') return view.children(n).flatMap((c) => terminalTiles(c.node));
    return [];
  };
  const extent = (n: Node) => {
    const ts = terminalTiles(n);
    return ts.length
      ? { x1: Math.min(...ts.map((t) => t.x)), x2: Math.max(...ts.map((t) => t.x + t.width)) }
      : undefined;
  };

  // Levels: 1 + tallest drawn child; a discontinuous group goes below groups it overlaps.
  const level = new Map<Id, number>();
  const levelOf = (n: Node): number => {
    if (n.kind !== 'composition' || folded.has(n.id)) return 0;
    const cached = level.get(n.id);
    if (cached !== undefined) return cached;
    const kids = view.children(n).map((c) => levelOf(c.node));
    const own = drawn(n) ? 1 + Math.max(0, ...kids) : Math.max(0, ...kids);
    level.set(n.id, own);
    return own;
  };
  for (const g of groups) levelOf(g);
  const descendants = (n: Node, acc = new Set<Id>()): Set<Id> => {
    if (n.kind === 'composition')
      for (const c of view.children(n)) {
        acc.add(c.node.id);
        descendants(c.node, acc);
      }
    return acc;
  };
  const disc = new Set(groups.filter((g) => isDiscontinuous(view, g)).map((g) => g.id));
  for (let pass = 0; pass < groups.length; pass++) {
    let changed = false;
    for (const g of groups) {
      if (!disc.has(g.id)) continue;
      const e = extent(g);
      const mine = descendants(g);
      for (const o of groups) {
        if (o.id === g.id || mine.has(o.id) || descendants(o).has(g.id)) continue;
        const f = extent(o);
        if (
          e &&
          f &&
          f.x1 < e.x2 &&
          e.x1 < f.x2 &&
          (level.get(o.id) ?? 0) >= (level.get(g.id) ?? 0)
        ) {
          level.set(g.id, (level.get(o.id) ?? 0) + 1);
          changed = true;
        }
      }
    }
    // Parents stay below their children.
    for (const g of groups) {
      const kids = view
        .children(g)
        .map((c) => (c.node.kind === 'composition' ? (level.get(c.node.id) ?? 0) : 0));
      const need = 1 + Math.max(0, ...kids);
      if ((level.get(g.id) ?? 0) < need) {
        level.set(g.id, need);
        changed = true;
      }
    }
    if (!changed) break;
  }

  // Rows: per level, pack groups whose label boxes would collide into extra rows.
  const labelsOf = (g: CompositionNode) => {
    const e = extent(g) ?? { x1: 0, x2: 0 };
    const centre = (e.x1 + e.x2) / 2;
    const text = constructionLabel(g);
    const rt = roleText(view.parentOf.get(g.id)?.child);
    const w = Math.max(
      ceil8(m.label(text) + 2 * geo.labelPadX),
      rt ? ceil8(m.roleChip(rt) + 2 * geo.chipPadX) : 0,
    );
    return {
      e,
      centre,
      text,
      rt,
      lo: Math.min(e.x1, centre - w / 2),
      hi: Math.max(e.x2, centre + w / 2),
    };
  };
  const byLevel = new Map<number, CompositionNode[]>();
  for (const g of groups) {
    const l = level.get(g.id) ?? 1;
    byLevel.set(l, [...(byLevel.get(l) ?? []), g]);
  }
  const rowOf = new Map<Id, number>();
  let nextRow = 0;
  for (const l of [...byLevel.keys()].sort((a, b) => a - b)) {
    const rows: { lo: number; hi: number }[][] = [];
    const gs = (byLevel.get(l) ?? []).sort((a, b) => labelsOf(b).centre - labelsOf(a).centre);
    for (const g of gs) {
      const L = labelsOf(g);
      let r = rows.findIndex((row) =>
        row.every((x) => L.hi + geo.labelGap <= x.lo || x.hi + geo.labelGap <= L.lo),
      );
      if (r < 0) {
        rows.push([]);
        r = rows.length - 1;
      }
      rows[r]?.push({ lo: L.lo, hi: L.hi });
      rowOf.set(g.id, nextRow + r);
    }
    nextRow += Math.max(1, rows.length);
  }

  // ---- 4. relation band above the words
  const nodeX = (id: Id): number | undefined => {
    const t = tileOf.get(id) ?? tileOf.get(coveredBy.get(id)?.id ?? '');
    if (t) return t.centre;
    const n = doc.nodes[id] ? view.resolve(id) : undefined;
    const e = n ? extent(n) : undefined;
    return e ? (e.x1 + e.x2) / 2 : undefined;
  };
  type ArcDraft = { r: (typeof visibleRels)[number]; x1: number; x2: number; stub?: string };
  const drafts: ArcDraft[] = visibleRels.flatMap((r) => {
    const end = (e: (typeof r)['from']) => ('node' in e ? nodeX(e.node) : undefined);
    const name = (e: (typeof r)['from']) =>
      'abstract' in e
        ? termLabel(e.abstract)
        : 'context' in e
          ? e.context
          : 'external' in e
            ? e.external.doc
            : undefined;
    const a = end(r.from);
    const b = end(r.to);
    if (a !== undefined && b !== undefined) return [{ r, x1: a, x2: b }];
    const at = a ?? b;
    return at === undefined
      ? []
      : [{ r, x1: at, x2: at - 48, stub: name(a === undefined ? r.from : r.to) }];
  });
  drafts.sort((p, q) => Math.abs(p.x2 - p.x1) - Math.abs(q.x2 - q.x1));
  const arcLevels: { lo: number; hi: number; level: number }[] = [];
  const arcRise = (level: number) => (level - 0.5) * geo.arcLevel;
  const placedArcs = drafts.map((d) => {
    const name = relationTypeOf(d.r.type)?.ar ?? termLabel(d.r.type);
    const text = d.stub ? `${name} ← ${d.stub}` : name;
    const width = ceil8(m.label(text) + 2 * geo.labelPadX);
    const x = (d.x1 + d.x2 - width) / 2;
    // Arc spans alone aren't enough: adjacent links can have captions wider than their span.
    const lo = Math.min(d.x1, d.x2, x);
    const hi = Math.max(d.x1, d.x2, x + width);
    let level = 1;
    for (const o of arcLevels)
      if (o.lo < hi + geo.labelGap && lo < o.hi + geo.labelGap && o.level >= level)
        level = o.level + 1;
    arcLevels.push({ lo, hi, level });
    return { ...d, level, label: { text, x, width, height: geo.arcLabelHeight } };
  });
  const maxArc = Math.max(0, ...placedArcs.map((a) => a.level));
  const top = maxArc ? arcRise(maxArc) + geo.arcLabelHeight / 2 + geo.labelGap - geo.tileY : 0;

  // ---- 5. brackets
  const brackets: Bracket[] = [];
  const anchors = new Map<Id, { x: number; y: number }>();
  for (const t of tiles) anchors.set(t.nodeId, { x: t.centre, y: top + geo.barY + geo.barHeight });
  const sorted = [...groups].sort((a, b) => (rowOf.get(a.id) ?? 0) - (rowOf.get(b.id) ?? 0));
  for (const g of sorted) {
    const L = labelsOf(g);
    const row = rowOf.get(g.id) ?? 0;
    const y = top + geo.bracketTop + row * geo.rowStep;
    // Solid over each member's extent, dashed across gaps between members (§15.3).
    const members = view.children(g).flatMap((c) => {
      const e = extent(c.node);
      return e ? [{ ...e, c }] : [];
    });
    members.sort((a, b) => a.x1 - b.x1);
    const pieces: Bracket['pieces'] = [];
    members.forEach((mb, i) => {
      pieces.push({ x1: mb.x1 + 1, x2: mb.x2 - 1, dashed: false });
      const next = members[i + 1];
      if (next && next.x1 > mb.x2) {
        // A gap that holds non-members is dashed; the space between adjacent words stays solid.
        const between = tiles.some(
          (t) =>
            t.x >= mb.x2 &&
            t.x + t.width <= next.x1 &&
            !members.some((x) => t.x >= x.x1 && t.x + t.width <= x.x2),
        );
        pieces.push({ x1: mb.x2 - 1, x2: next.x1 + 1, dashed: between });
      }
    });
    const drops = members.map((mb) => {
      const a = anchors.get(mb.c.node.id) ?? { x: (mb.x1 + mb.x2) / 2, y: y - geo.tick };
      return { x: a.x, y1: a.y, y2: y, nodeId: mb.c.node.id };
    });
    const lw = ceil8(m.label(L.text) + 2 * geo.labelPadX);
    const label: Box = {
      text: L.text,
      x: L.centre - lw / 2,
      y: y + geo.labelGap,
      width: lw,
      height: geo.labelHeight,
    };
    const rw = L.rt ? ceil8(m.roleChip(L.rt) + 2 * geo.chipPadX) : 0;
    const role: Box | null = L.rt
      ? {
          text: L.rt,
          x: L.centre - rw / 2,
          y: label.y + label.height + geo.roleLabelGap,
          width: rw,
          height: geo.roleHeight,
        }
      : null;
    let hx = label.x - geo.labelGap;
    const holes = g.children
      .filter((e) => e.childId === null)
      .map((e) => {
        const text = e.role ? roleText({ edge: e, role: e.role, qualifiers: [], node: g }) : '؟';
        const w = ceil8(m.label(text) + 2 * geo.chipPadX);
        hx -= w;
        const box = { text, x: hx, y: label.y, width: w, height: label.height, edgeId: e.id };
        hx -= geo.labelGap;
        return box;
      });
    const last = role ?? label;
    const bottom = last.y + last.height;
    anchors.set(g.id, { x: L.centre, y: bottom });
    const parent = view.parentOf.get(g.id);
    brackets.push({
      nodeId: g.id,
      edgeId: parent?.child.edge.id ?? null,
      construction: g.construction,
      level: level.get(g.id) ?? 1,
      row,
      y,
      pieces,
      drops,
      label,
      role,
      holes,
      position: positionOf(view, g.id),
      untyped: !g.construction,
      discontinuous: disc.has(g.id),
      ...(parent?.child.choiceId ? { choiceId: parent.child.choiceId } : {}),
      x1: L.e.x1,
      x2: L.e.x2,
      anchor: { x: L.centre, y: bottom },
    });
  }

  // ---- 6. arcs (above the tiles: y grows upward from the tile top)
  const arcs: Arc[] = placedArcs.map(({ r, x1, x2, stub, level, label }) => {
    const y0 = top + geo.tileY;
    const rise = arcRise(level);
    // At t = 1/2 the two controls contribute 3/4 of the height. Put the caption on the crest.
    const controlY = y0 - (4 * rise) / 3;
    return {
      relationId: r.id,
      type: r.type,
      d: `M ${x1} ${y0} C ${x1} ${controlY} ${x2} ${controlY} ${x2} ${y0}`,
      label: { ...label, y: y0 - rise - label.height / 2 },
      ...(stub ? { stub } : {}),
    };
  });

  // ---- 7. size and row labels
  const anyClass = tiles.some((t) => t.classLabel);
  const anyRole = tiles.some((t) => t.roleLabel || t.rolePlaceholder);
  const contentBottom = Math.max(
    top + geo.tileY + geo.tileHeight,
    tints.length ? top + geo.wordTint.top + geo.wordTint.height : 0,
    anyClass || anyRole ? top + geo.barY + geo.barHeight : 0,
    ...brackets.map((b) => b.anchor.y),
  );
  // Without captions (compact) a row's y is its first line: the layers are still listed.
  const rl = geo.rowLabels ?? { words: geo.tileY, type: geo.typeY, role: geo.roleY };
  const rows: Scene['rows'] = [{ id: 'words', y: top + rl.words }];
  if (anyClass) rows.push({ id: 'type', y: top + rl.type });
  if (anyClass || anyRole) rows.push({ id: 'role', y: top + rl.role });
  if (brackets.length) rows.push({ id: 'groups', y: top + geo.bracketTop + geo.labelGap + 4 });
  const wordsOnly = !anyClass && !anyRole && !brackets.length;
  return {
    geo,
    width,
    height: contentBottom + (wordsOnly ? geo.bottomPaddingWordsOnly : geo.bottomPadding),
    contentBottom,
    top,
    tints: tints.map((t) => ({ ...t, y: t.y + top })),
    tiles,
    brackets,
    arcs,
    rows,
  };
}
