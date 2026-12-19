/**
 * Edit builders: what the editor's tools mean, written as spec ops over the current view.
 * Pure and framework-free. They never decide grammar: every op records a choice the learner made.
 */

import { cmOrder, cmRequired, contentModel } from '../advise/contentModel.ts';
import { readingOrder, segmentText } from '../model/derive.ts';
import type {
  AnalysisDoc,
  CompositionNode,
  Id,
  ImplicitKind,
  ImplicitNode,
  LeafNode,
  Node,
  RoleEdge,
  Segment,
  TermId,
} from '../model/doc.ts';
import type { View } from '../model/view.ts';
import { constructionOf, rootClass } from '../registry/index.ts';
import { staleAttrs } from '../sarf/attributes.ts';
import type { Op } from './ops.ts';

export type WordType = 'ism' | 'fiil' | 'harf';
export const TYPE_CLASS: Record<WordType, TermId> = {
  ism: 'class/ism',
  fiil: 'class/fiil',
  harf: 'class/harf',
};

/** A leaf or implicit node as the editor shows it: one tile. */
export interface Part {
  id: Id;
  node: LeafNode | ImplicitNode;
  /** The text as written, or the implicit text in brackets. */
  text: string;
  /** Written word it belongs to (implicit nodes: their anchor's word, or -1). */
  wordIndex: number;
  edge: RoleEdge | undefined;
  parentId: Id | undefined;
  role: TermId | null;
  wordClass: TermId | undefined;
  type: WordType | undefined;
  /** Position in reading order. */
  order: number;
}

/** Leaves and implicit nodes of the view, in reading order (implicit nodes at their anchor). */
export function partsInOrder(view: View): Part[] {
  const doc = view.doc;
  return readingOrder(view).map((n, order) => {
    const p = view.parentOf.get(n.id);
    const s = n.kind === 'leaf' ? (doc.segments[n.segmentId] as Segment) : undefined;
    return {
      id: n.id,
      node: n,
      text: s ? segmentText(doc, s) : `(${n.kind === 'implicit' ? (n.text ?? '∅') : ''})`,
      wordIndex: s
        ? s.wordIndex
        : n.kind === 'implicit' && n.anchor
          ? (doc.segments[n.anchor.segmentId]?.wordIndex ?? -1)
          : -1,
      edge: p?.child.edge,
      parentId: p?.parent.id,
      role: p?.child.role ?? null,
      wordClass: n.wordClass,
      type: rootClass(n.wordClass),
      order,
    };
  });
}

export const partOf = (view: View, id: Id) => partsInOrder(view).find((p) => p.id === id);

/** The learner's "left out on purpose" (attributes.yaml; docs/labelling-flow-v3.md §7). */
export const UNLABELLED = 'attr/unlabelled';
export const isLeftOut = (n: Node | undefined) =>
  !!n && (n.kind === 'leaf' || n.kind === 'implicit') && n.attrs?.[UNLABELLED] !== undefined;

type Labels = Pick<Part, 'wordClass' | 'role' | 'node'>;
/**
 * A part is done when it carries what the learner chose to say of it: its word class, its role,
 * or both, as *Tasheel al-Nahw* labels a box (docs/tasheel-labelling.md), or it was left out on
 * purpose. The one test of "done" for a part: progress, status, the advance, n / N and the tiles.
 */
export const isPartDone = (p: Labels) => !!p.wordClass || !!p.role || isLeftOut(p.node);
/** Both halves recorded, or left out: what "Ask both" walks towards. */
export const hasBoth = (p: Labels) => (!!p.wordClass && !!p.role) || isLeftOut(p.node);
/** Class and role both recorded (the full analysis). */
export const isLabelled = (p: Labels) => !!p.wordClass && !!p.role;

/**
 * The next part after `fromId` in reading order that still needs work: by default one that is not
 * done; with `both` (Ask both), one that lacks either half and was not left out.
 */
export function nextUnlabelled(
  view: View,
  fromId: Id,
  opts: { both?: boolean } = {},
): Id | undefined {
  const parts = partsInOrder(view);
  const i = parts.findIndex((p) => p.id === fromId);
  const after = [...parts.slice(i + 1), ...parts.slice(0, Math.max(0, i))];
  const needs = opts.both ? (p: Part) => !hasBoth(p) : (p: Part) => !isPartDone(p);
  return after.find(needs)?.id;
}

/** Clears the left-out mark, in the same step as a label given to the part. */
const clearLeftOut = (n: Node | undefined, id: Id): Op[] =>
  isLeftOut(n) ? [{ op: 'attr.set', target: { node: id }, attr: UNLABELLED }] : [];

const batchOf = (label: string, ops: Op[]): Op | null =>
  ops.length === 0 ? null : ops.length === 1 ? (ops[0] as Op) : { op: 'batch', label, ops };

/**
 * Classify a part by its type. A part already in a subclass of that type keeps it. A first
 * classification keeps the role (a role-only box gaining its class); a change of type clears it.
 */
export function setTypeOp(view: View, id: Id, type: WordType): Op | null {
  const p = partOf(view, id);
  if (!p) return null;
  if (p.type === type) return null;
  const ops: Op[] = [{ op: 'class.set', nodeId: id, wordClass: TYPE_CLASS[type] }];
  // A new type makes the old role meaningless: it is cleared (as the editor always did).
  if (p.type && p.role && p.edge) ops.push({ op: 'role.set', edgeId: p.edge.id, role: null });
  // So are the facts the new type does not take (a verb's voice on a noun): one undo step brings
  // them back with the type.
  for (const attr of staleAttrs({ wordClass: TYPE_CLASS[type], attrs: p.node.attrs }))
    ops.push({ op: 'attr.set', target: { node: id }, attr });
  ops.push(...clearLeftOut(p.node, id));
  return batchOf('type', ops);
}

/**
 * Give a part a word class picked by name (فعل ماض، حرف جر، اسم الإشارة): one step that also
 * clears facts the class does not take and the left-out mark. A change of root type clears the
 * role, as `setTypeOp`; a class within the same type keeps it.
 */
export function setPartClassOp(view: View, id: Id, wordClass: TermId): Op | null {
  const p = partOf(view, id);
  if (!p || p.wordClass === wordClass) return null;
  const ops: Op[] = [{ op: 'class.set', nodeId: id, wordClass }];
  if (p.type && rootClass(wordClass) !== p.type && p.role && p.edge)
    ops.push({ op: 'role.set', edgeId: p.edge.id, role: null });
  for (const attr of staleAttrs({ wordClass, attrs: p.node.attrs }))
    ops.push({ op: 'attr.set', target: { node: id }, attr });
  ops.push(...clearLeftOut(p.node, id));
  return batchOf('class', ops);
}

export const setClassOp = (id: Id, wordClass: TermId | undefined): Op => ({
  op: 'class.set',
  nodeId: id,
  ...(wordClass ? { wordClass } : {}),
});

/** The role of a node in its parent (the edge that holds it in this view). A part given a role
 * loses its left-out mark in the same step. */
export function setRoleOp(view: View, id: Id, role: TermId | null): Op | null {
  const p = view.parentOf.get(id);
  if (!p) return null;
  const set: Op = { op: 'role.set', edgeId: p.child.edge.id, role };
  if (!role) return set;
  const cleared = clearLeftOut(view.doc.nodes[id], id);
  return cleared.length ? { op: 'batch', label: 'role', ops: [set, ...cleared] } : set;
}

/**
 * Leave a part out on purpose (Tasheel's silent تاء): only a part with nothing recorded, so
 * nothing is ever lost by it. Undefined `on` toggles; the mark is the only change.
 */
export function leaveOutOp(view: View, id: Id, on?: boolean): Op | null {
  const p = partOf(view, id);
  if (!p) return null;
  const now = isLeftOut(p.node);
  const want = on ?? !now;
  if (want === now) return null;
  if (want && (p.wordClass || p.role)) return null;
  return {
    op: 'attr.set',
    target: { node: id },
    attr: UNLABELLED,
    ...(want ? { value: 'yes' } : {}),
  };
}

/**
 * Cut a written word into parts (the pieces' texts must concatenate to the word). The first piece
 * keeps the word's first leaf, with its class, role and place; the others become new leaves
 * right after it. Re-cutting a word first merges it back (its other leaves are removed).
 */
export function splitWordOps(
  view: View,
  wordIndex: number,
  pieces: string[],
  newId: () => Id,
): Op | null {
  const doc = view.doc;
  const segs = Object.values(doc.segments)
    .filter((s) => s.wordIndex === wordIndex)
    .sort((a, b) => a.span.start - b.span.start);
  const first = segs[0];
  if (!first) return null;
  const start = first.span.start;
  const end = (segs.at(-1) as Segment).span.end;
  const word = doc.source.text.slice(start, end);
  if (pieces.join('') !== word || pieces.some((x) => !x)) return null;
  const current = segs.map((s) => segmentText(doc, s));
  if (current.join('|') === pieces.join('|')) return null;

  const leafOn = (sid: Id) =>
    Object.values(doc.nodes).find((n): n is LeafNode => n.kind === 'leaf' && n.segmentId === sid);
  const ops: Op[] = [];
  for (const s of segs.slice(1)) {
    const leaf = leafOn(s.id);
    if (leaf) ops.push({ op: 'node.delete', nodeId: leaf.id, mode: 'cascade' });
  }
  if (segs.length > 1)
    ops.push({ op: 'segment.merge', segmentIds: segs.map((s) => s.id), newId: first.id });
  if (pieces.length > 1) {
    const cuts: number[] = [];
    let at = start;
    for (const piece of pieces.slice(0, -1)) {
      at += piece.length;
      cuts.push(at);
    }
    const ids = [first.id, ...pieces.slice(1).map(() => newId())];
    ops.push({ op: 'segment.split', segmentId: first.id, cuts, newIds: ids });
    const anchor = leafOn(first.id);
    const holder = anchor ? view.parentOf.get(anchor.id) : undefined;
    const index = holder
      ? holder.parent.children.findIndex((e) => e.id === holder.child.edge.id)
      : -1;
    ids.slice(1).forEach((sid, i) => {
      const nid = newId();
      ops.push({ op: 'leaf.create', nodeId: nid, segmentId: sid });
      if (holder) {
        ops.push({
          op: 'reparent',
          nodeId: nid,
          newParentId: holder.parent.id,
          edgeId: newId(),
          role: null,
          index: index + 1 + i,
        });
      }
    });
  }
  return { op: 'batch', label: 'split', ops };
}

export interface ImplicitSpec {
  implicitKind: ImplicitKind;
  text?: string;
  wordClass?: TermId;
  /** Position relative to the selected node; inside places it within the written anchor. */
  side?: 'before' | 'after' | 'inside';
  necessity?: ImplicitNode['necessity'];
}

/** Add an implicit node (hidden pronoun, elided word…) beside a part, in the same group. */
export function addImplicitOps(
  view: View,
  anchorId: Id,
  spec: ImplicitSpec,
  newId: () => Id,
): Op | null {
  const anchor = view.doc.nodes[anchorId];
  const segmentId =
    anchor?.kind === 'leaf'
      ? anchor.segmentId
      : anchor?.kind === 'implicit'
        ? anchor.anchor?.segmentId
        : undefined;
  if (!segmentId) return null;
  const holder = view.parentOf.get(anchorId);
  // Implied words share a written anchor. When adding beside one, inherit its surface position;
  // the insertion order in their group distinguishes the two at that same position.
  const side =
    anchor?.kind === 'implicit' && spec.side !== 'inside'
      ? (anchor.anchor?.side ?? 'after')
      : (spec.side ?? 'after');
  const nid = newId();
  const ops: Op[] = [
    {
      op: 'implicit.create',
      nodeId: nid,
      implicitKind: spec.implicitKind,
      ...(spec.text ? { text: spec.text } : {}),
      ...(spec.wordClass ? { wordClass: spec.wordClass } : {}),
      ...(spec.necessity ? { necessity: spec.necessity } : {}),
      anchor: { segmentId, side },
    },
  ];
  if (holder) {
    const index = holder.parent.children.findIndex((e) => e.id === holder.child.edge.id);
    ops.push({
      op: 'reparent',
      nodeId: nid,
      newParentId: holder.parent.id,
      edgeId: newId(),
      role: null,
      index: index + (spec.side === 'before' ? 0 : 1),
    });
  }
  return { op: 'batch', label: 'implicit', ops };
}

/** First surface position of a node (for ordering a group's children in reading order). */
function firstOrder(view: View, n: Node, parts: Map<Id, number>): number {
  if (n.kind === 'leaf' || n.kind === 'implicit')
    return parts.get(n.id) ?? Number.POSITIVE_INFINITY;
  if (n.kind === 'composition')
    return Math.min(
      Number.POSITIVE_INFINITY,
      ...view.children(n).map((c) => firstOrder(view, c.node, parts)),
    );
  return Number.POSITIVE_INFINITY;
}

/**
 * Group nodes (parts or groups, adjacent or not) into a new composition, typed or untyped. The
 * children keep their roles and their edge ids; the group takes the first child's place.
 */
export function groupOp(
  view: View,
  ids: Id[],
  construction: TermId | null,
  newId: () => Id,
): Op | null {
  const nodes = [...new Set(ids)].map((id) => view.resolve(id)).filter(Boolean);
  if (!nodes.length) return null;
  const order = new Map(partsInOrder(view).map((p) => [p.id, p.order]));
  nodes.sort((a, b) => firstOrder(view, a, order) - firstOrder(view, b, order));
  // A node inside another selected node is already in the group.
  const inside = (x: Node, y: Node): boolean => {
    if (y.kind !== 'composition') return false;
    return view.children(y).some((c) => c.node.id === x.id || inside(x, c.node));
  };
  const top = nodes.filter((x) => !nodes.some((y) => y !== x && inside(x, y)));
  return {
    op: 'group',
    nodeId: newId(),
    childIds: top.map((n) => n.id),
    edgeIds: top.map((n) => view.parentOf.get(n.id)?.child.edge.id ?? newId()),
    construction,
    parentEdgeId: newId(),
  };
}

/** Erase: a part loses its class and role; an implicit node goes; a group is ungrouped. */
export function eraseOp(view: View, id: Id): Op | null {
  const n = view.doc.nodes[id];
  if (!n) return null;
  if (n.kind === 'implicit') return { op: 'node.delete', nodeId: id, mode: 'cascade' };
  if (n.kind === 'composition') {
    if (view.doc.roots.includes(id) || n.construction === 'cx/nass') return null;
    return { op: 'ungroup', nodeId: id };
  }
  if (n.kind === 'leaf') {
    const ops: Op[] = [];
    if (n.wordClass) ops.push({ op: 'class.set', nodeId: id });
    const p = view.parentOf.get(id);
    if (p?.child.role) ops.push({ op: 'role.set', edgeId: p.child.edge.id, role: null });
    for (const k of Object.keys(n.attrs ?? {}))
      ops.push({ op: 'attr.set', target: { node: id }, attr: k });
    return ops.length ? { op: 'batch', label: 'erase', ops } : null;
  }
  return null;
}

/** The written words of the text, in order, with their segments. */
export function writtenWords(
  doc: AnalysisDoc,
): { wordIndex: number; text: string; segments: Segment[] }[] {
  const byWord = new Map<number, Segment[]>();
  for (const s of Object.values(doc.segments))
    byWord.set(s.wordIndex, [...(byWord.get(s.wordIndex) ?? []), s]);
  return [...byWord.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([wordIndex, segments]) => {
      segments.sort((a, b) => a.span.start - b.span.start);
      const start = segments[0]?.span.start ?? 0;
      const end = segments.at(-1)?.span.end ?? 0;
      return { wordIndex, text: doc.source.text.slice(start, end), segments };
    });
}

/**
 * Record another analysis of a node (spec §13.2 "Record another analysis"): wrap it in a choice
 * (unless it already is one's alternative) and add an alternative. `role` only: the same node with
 * another role on its edge (حال أو خبر ثانٍ). Otherwise a copy of the subtree to edit: groups are
 * copied with new ids, words and implicit nodes are shared (like ex02 and ex05). The copy is put
 * in place with the engine's `put` op (the spec's ops have no "create a group that shares its
 * children"). Returns the op and the new alternative's id.
 */
export function addAlternativeOps(
  view: View,
  nodeId: Id,
  newId: () => Id,
  opts: { roleOnly?: TermId | null; label?: string } = {},
): { op: Op; choiceId: Id; alternativeId: Id } | null {
  const holder = view.parentOf.get(nodeId);
  const node = view.doc.nodes[nodeId];
  if (!node || node.kind === 'choice') return null;
  const ops: Op[] = [];
  let choiceId = holder?.child.choiceId;
  if (!choiceId) {
    choiceId = newId();
    ops.push({ op: 'choice.wrap', nodeId, choiceId, alternativeId: newId() });
  }
  const alternativeId = newId();
  let altNode = nodeId;
  if (opts.roleOnly === undefined && node.kind === 'composition') {
    const copies: Record<Id, Node> = {};
    const copy = (n: Node): Id => {
      if (n.kind !== 'composition') return n.id;
      const id = newId();
      copies[id] = {
        ...JSON.parse(JSON.stringify(n)),
        id,
        children: n.children.map((e) => ({
          ...JSON.parse(JSON.stringify(e)),
          id: newId(),
          childId:
            e.childId && view.doc.nodes[e.childId]
              ? copy(view.doc.nodes[e.childId] as Node)
              : e.childId,
        })),
      };
      return id;
    };
    altNode = copy(node);
    ops.push({ op: 'put', nodes: copies });
  }
  ops.push({
    op: 'choice.addAlternative',
    choiceId,
    alternative: {
      id: alternativeId,
      nodeId: altNode,
      ...(opts.label ? { label: opts.label } : {}),
      ...(opts.roleOnly !== undefined ? { role: opts.roleOnly } : {}),
    },
  });
  return { op: { op: 'batch', label: 'alternative', ops }, choiceId, alternativeId };
}

export interface Slot {
  role: TermId;
  /** The content model requires it (at least once). */
  required: boolean;
  /** Children holding this role now (filled), and empty slots (holes) for it. */
  filled: number;
  holes: Id[];
}

/**
 * A construction's slots for top-down building (spec §13.2): its content model's roles in
 * canonical order, with how many children fill each and which holes are waiting.
 */
export function slotsOf(view: View, groupId: Id): Slot[] {
  const g = view.doc.nodes[groupId];
  if (g?.kind !== 'composition') return [];
  const cm = contentModel(constructionOf(g.construction)?.content);
  if (!cm) return [];
  const required = cmRequired(cm);
  return cmOrder(cm).map((slug) => {
    const role = `role/${slug}`;
    return {
      role,
      required: required.has(slug),
      filled: view.children(g).filter((c) => c.role === role).length,
      holes: g.children.filter((e) => e.childId === null && e.role === role).map((e) => e.id),
    };
  });
}

/** Add holes: for the given roles, or for every required role that is still empty. */
export function addSlotsOps(view: View, groupId: Id, newId: () => Id, roles?: TermId[]): Op | null {
  const want =
    roles ??
    slotsOf(view, groupId)
      .filter((s) => s.required && !s.filled && !s.holes.length)
      .map((s) => s.role);
  if (!want.length) return null;
  return {
    op: 'batch',
    label: 'slots',
    ops: want.map((role) => ({ op: 'slot.add', parentId: groupId, edgeId: newId(), role })),
  };
}

/** Fill a hole with a part or group: it moves into the slot and takes the slot's role. */
export const fillSlotOp = (edgeId: Id, nodeId: Id): Op => ({
  op: 'slot.fill',
  edgeId,
  childId: nodeId,
});

/**
 * Move a part or group into another group (drag to reparent, or the inspector's "Move to"), at
 * `index` among its children (the end when omitted). Within the same group it only reorders and
 * keeps the role; into another group the role is cleared, since it belonged to the old one.
 * Null when the move is impossible (into itself or something inside it, spec I2).
 */
export function moveOp(view: View, nodeId: Id, groupId: Id, index?: number): Op | null {
  const target = view.doc.nodes[groupId];
  if (target?.kind !== 'composition' || !view.doc.nodes[nodeId]) return null;
  if (moveBlocked(view, nodeId, groupId)) return null;
  const same = view.parentOf.get(nodeId)?.parent.id === groupId;
  return {
    op: 'reparent',
    nodeId,
    newParentId: groupId,
    ...(same ? {} : { role: null }),
    ...(index === undefined ? {} : { index }),
  };
}

const moveBlocked = (view: View, nodeId: Id, groupId: Id) => {
  for (let id: Id | undefined = groupId; id; id = view.parentOf.get(id)?.parent.id)
    if (id === nodeId) return true;
  return false;
};

/** Groups a node can be moved into: every reached group but itself and those inside it. */
export function moveTargets(view: View, nodeId: Id): CompositionNode[] {
  return view.reached.filter(
    (n): n is CompositionNode => n.kind === 'composition' && !moveBlocked(view, nodeId, n.id),
  );
}
