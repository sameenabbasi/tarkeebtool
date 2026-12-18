/**
 * The operation engine (spec §13.1). Every edit is an `Op` (docs/tarkib-spec/schema/model.ts);
 * `applyOp` returns the new document and the op's inverse, which the undo stack stores. Ops
 * succeed whenever data integrity holds (I1–I8) and never enforce grammar. Identity is kept:
 * no op re-creates a node it does not create or delete.
 *
 * Inverses are exact restore batches: `put` ops that set back every node, segment, relation and
 * reading the op changed, plus the roots and meta. They are an engine extension to the spec's Op
 * union (docs/decisions.md); forward edits always use the spec's ops.
 */
import { produce } from 'immer';
import type {
  Alternative,
  AnalysisDoc,
  AttrValue,
  CompositionNode,
  Id,
  ImplicitNode,
  Node,
  Override,
  Position,
  Reading,
  Relation,
  RoleEdge,
  Segment,
  TermId,
} from '../model/doc.ts';
import { integrityErrors } from '../model/integrity.ts';
import { constructionOf } from '../registry/index.ts';

export type EdgeTarget = { node: Id } | { edge: Id };

export type Op =
  | { op: 'segment.split'; segmentId: Id; cuts: number[]; newIds: Id[] }
  | { op: 'segment.merge'; segmentIds: Id[]; newId: Id }
  | { op: 'segment.setRestored'; segmentId: Id; restored?: string }
  | { op: 'leaf.create'; nodeId: Id; segmentId: Id; wordClass?: TermId }
  /** Engine extension: (re)classify a leaf or implicit node in place, keeping its identity. */
  | { op: 'class.set'; nodeId: Id; wordClass?: TermId }
  | {
      op: 'implicit.create';
      nodeId: Id;
      implicitKind: ImplicitNode['implicitKind'];
      text?: string;
      wordClass?: TermId;
      anchor?: ImplicitNode['anchor'];
      necessity?: ImplicitNode['necessity'];
    }
  | {
      op: 'group';
      nodeId: Id;
      childIds: Id[];
      edgeIds: Id[];
      construction?: TermId | null;
      roles?: (TermId | null)[];
      /** Engine extension: the id of the new group's edge in the former parent. */
      parentEdgeId?: Id;
    }
  | { op: 'ungroup'; nodeId: Id }
  | { op: 'construction.set'; nodeId: Id; construction: TermId | null }
  | { op: 'role.set'; edgeId: Id; role: TermId | null }
  | { op: 'qualifiers.set'; edgeId: Id; qualifiers: TermId[] }
  | { op: 'position.set'; edgeId: Id; position?: Position }
  | { op: 'slot.add'; parentId: Id; edgeId: Id; role: TermId; index?: number }
  | { op: 'slot.fill'; edgeId: Id; childId: Id }
  /** Engine extension: remove an empty slot (a hole); the spec has no op for it. */
  | { op: 'slot.remove'; edgeId: Id }
  | {
      op: 'reparent';
      nodeId: Id;
      newParentId: Id | null;
      edgeId?: Id;
      role?: TermId | null;
      /** Engine extension: where to insert among the new parent's children. */
      index?: number;
    }
  | { op: 'node.delete'; nodeId: Id; mode: 'promoteChildren' | 'cascade' }
  | { op: 'attr.set'; target: EdgeTarget; attr: TermId; value?: AttrValue }
  | { op: 'facet.set'; nodeId: Id; facet: TermId; value?: string }
  | { op: 'relation.add'; relation: Relation }
  | { op: 'relation.remove'; relationId: Id }
  | { op: 'choice.wrap'; nodeId: Id; choiceId: Id; alternativeId: Id; label?: string }
  | { op: 'choice.addAlternative'; choiceId: Id; alternative: Alternative }
  | { op: 'choice.removeAlternative'; choiceId: Id; alternativeId: Id }
  | { op: 'reading.set'; reading: Reading }
  | { op: 'reading.remove'; readingId: Id }
  | { op: 'override.add'; target: EdgeTarget; override: Override }
  | { op: 'override.remove'; target: EdgeTarget; rule: string }
  | { op: 'batch'; label: string; ops: Op[] }
  // ---- inverse-only restore ops (engine extension) ----
  | {
      op: 'put';
      nodes?: Record<Id, Node | null>;
      segments?: Record<Id, Segment | null>;
      relations?: Record<Id, Relation | null>;
      readings?: Record<Id, Reading | null>;
      roots?: Id[];
    };

export class OpError extends Error {
  readonly op: Op;
  constructor(message: string, op: Op) {
    super(message);
    this.op = op;
  }
}

export interface Applied {
  doc: AnalysisDoc;
  inverse: Op;
}

/** Applies an op; throws OpError (leaving nothing changed) if it would break integrity. */
export function applyOp(doc: AnalysisDoc, op: Op, opts: { check?: boolean } = {}): Applied {
  const next = produce(doc, (d) => {
    run(d as AnalysisDoc, op);
  });
  if (opts.check !== false) {
    const errs = integrityErrors(next);
    if (errs.length) throw new OpError(`${op.op}: ${errs[0]?.message}`, op);
  }
  return { doc: next, inverse: restoreOp(next, doc) };
}

/** The `put` op that turns `from` back into `to` (only what differs, compared by reference). */
export function restoreOp(from: AnalysisDoc, to: AnalysisDoc): Op {
  const diff = <T>(a: Record<Id, T> | undefined, b: Record<Id, T> | undefined) => {
    const out: Record<Id, T | null> = {};
    for (const k of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) {
      if (a?.[k] !== b?.[k]) out[k] = b?.[k] ?? null;
    }
    return Object.keys(out).length ? out : undefined;
  };
  const p: Extract<Op, { op: 'put' }> = { op: 'put' };
  const nodes = diff(from.nodes, to.nodes);
  const segments = diff(from.segments, to.segments);
  const relations = diff(from.relations, to.relations);
  const readings = from.readings === to.readings ? undefined : diff(from.readings, to.readings);
  if (nodes) p.nodes = nodes;
  if (segments) p.segments = segments;
  if (relations) p.relations = relations;
  if (readings) p.readings = readings;
  if (from.roots !== to.roots) p.roots = [...to.roots];
  return p;
}

// ---------------------------------------------------------------- helpers over a draft

const fail = (op: Op, msg: string): never => {
  throw new OpError(`${op.op}: ${msg}`, op);
};

function compositions(d: AnalysisDoc): CompositionNode[] {
  return Object.values(d.nodes).filter((n): n is CompositionNode => n.kind === 'composition');
}

/** Every edge that holds a node (one per parent; several only across alternatives). */
function edgesTo(
  d: AnalysisDoc,
  id: Id,
): { parent: CompositionNode; edge: RoleEdge; index: number }[] {
  const out: { parent: CompositionNode; edge: RoleEdge; index: number }[] = [];
  for (const p of compositions(d)) {
    p.children.forEach((edge, index) => {
      if (edge.childId === id) out.push({ parent: p, edge, index });
    });
  }
  return out;
}

function findEdge(
  d: AnalysisDoc,
  edgeId: Id,
): { parent: CompositionNode; edge: RoleEdge; index: number } | undefined {
  for (const p of compositions(d)) {
    const index = p.children.findIndex((e) => e.id === edgeId);
    if (index >= 0) return { parent: p, edge: p.children[index] as RoleEdge, index };
  }
  return undefined;
}

const exists = (d: AnalysisDoc, id: Id) => id in d.nodes || id in d.segments || id in d.relations;

function unlink(d: AnalysisDoc, id: Id) {
  for (const p of compositions(d)) p.children = p.children.filter((e) => e.childId !== id);
  d.roots = d.roots.filter((r) => r !== id);
  for (const n of Object.values(d.nodes)) {
    if (n.kind === 'choice') n.alternatives = n.alternatives.filter((a) => a.nodeId !== id);
  }
}

function dropRelationsOf(d: AnalysisDoc, ids: Set<Id>) {
  for (const [rid, r] of Object.entries(d.relations)) {
    const touches = [r.from, r.to].some((e) => 'node' in e && ids.has(e.node));
    if (touches) delete d.relations[rid];
  }
  for (const n of Object.values(d.nodes)) {
    if (n.kind !== 'choice') continue;
    for (const a of n.alternatives) {
      if (a.relationIds) a.relationIds = a.relationIds.filter((r) => r in d.relations);
      if (a.relationIds?.length === 0) delete a.relationIds;
    }
  }
}

function graphemeBoundaries(text: string): Set<number> {
  const seg = new Intl.Segmenter('ar', { granularity: 'grapheme' });
  return new Set([...seg.segment(text)].map((s) => s.index).concat(text.length));
}

const targetOf = (d: AnalysisDoc, op: Op, t: EdgeTarget): Node | RoleEdge => {
  if ('node' in t) return d.nodes[t.node] ?? fail(op, `no node ${t.node}`);
  return findEdge(d, t.edge)?.edge ?? fail(op, `no edge ${t.edge}`);
};

/** Sets or (for null) deletes each entry. */
function putAll<T>(into: Record<Id, T>, entries: Record<Id, T | null> | undefined) {
  for (const [k, v] of Object.entries(entries ?? {})) {
    if (v) into[k] = v;
    else delete into[k];
  }
}

// ---------------------------------------------------------------- the ops

function run(d: AnalysisDoc, op: Op): void {
  switch (op.op) {
    case 'batch':
      for (const o of op.ops) run(d, o);
      return;

    case 'put':
      putAll(d.nodes, op.nodes);
      putAll(d.segments, op.segments);
      putAll(d.relations, op.relations);
      if (op.readings) {
        d.readings ??= {};
        putAll(d.readings, op.readings);
        if (!Object.keys(d.readings).length) delete d.readings;
      }
      if (op.roots) d.roots = op.roots;
      return;

    case 'segment.split': {
      const s = d.segments[op.segmentId] ?? fail(op, 'no such segment');
      const cuts = [...op.cuts].sort((a, b) => a - b);
      if (op.newIds.length !== cuts.length + 1) fail(op, 'need one new id per piece');
      const bounds = graphemeBoundaries(d.source.text);
      if (cuts.some((c) => c <= s.span.start || c >= s.span.end || !bounds.has(c))) {
        fail(op, 'cuts must fall between letters inside the segment');
      }
      const edges = [s.span.start, ...cuts, s.span.end];
      delete d.segments[op.segmentId];
      op.newIds.forEach((id, i) => {
        if (id !== op.segmentId && exists(d, id)) fail(op, `id ${id} is taken`);
        const start = edges[i] as number;
        const end = edges[i + 1] as number;
        d.segments[id] = {
          id,
          sourceId: s.sourceId,
          span: { start, end },
          quote: { exact: d.source.text.slice(start, end) },
          wordIndex: s.wordIndex,
        };
      });
      // Leaves and anchors on the old segment move to the first piece.
      const first = op.newIds[0] as Id;
      for (const n of Object.values(d.nodes)) {
        if (n.kind === 'leaf' && n.segmentId === op.segmentId) n.segmentId = first;
        if (n.kind === 'implicit' && n.anchor?.segmentId === op.segmentId)
          n.anchor.segmentId = first;
      }
      return;
    }

    case 'segment.merge': {
      const segs = op.segmentIds.map((id) => d.segments[id] ?? fail(op, `no segment ${id}`));
      segs.sort((a, b) => a.span.start - b.span.start);
      for (let i = 1; i < segs.length; i++) {
        if ((segs[i] as Segment).span.start !== (segs[i - 1] as Segment).span.end)
          fail(op, 'segments are not adjacent');
      }
      const leaves = Object.values(d.nodes).filter(
        (n) => n.kind === 'leaf' && op.segmentIds.includes(n.segmentId),
      );
      if (leaves.length > 1) fail(op, 'delete the other parts’ leaves first');
      const start = (segs[0] as Segment).span.start;
      const end = (segs.at(-1) as Segment).span.end;
      const sourceId = (segs[0] as Segment).sourceId;
      const wordIndex = (segs[0] as Segment).wordIndex;
      for (const s of segs) delete d.segments[s.id];
      if (op.newId !== op.segmentIds[0] && exists(d, op.newId)) fail(op, `id ${op.newId} is taken`);
      d.segments[op.newId] = {
        id: op.newId,
        sourceId,
        span: { start, end },
        quote: { exact: d.source.text.slice(start, end) },
        wordIndex,
      };
      for (const n of Object.values(d.nodes)) {
        if (n.kind === 'leaf' && op.segmentIds.includes(n.segmentId)) n.segmentId = op.newId;
        if (n.kind === 'implicit' && n.anchor && op.segmentIds.includes(n.anchor.segmentId))
          n.anchor.segmentId = op.newId;
      }
      return;
    }

    case 'segment.setRestored': {
      const s = d.segments[op.segmentId] ?? fail(op, 'no such segment');
      if (op.restored) s.restored = op.restored;
      else delete s.restored;
      return;
    }

    case 'leaf.create':
      if (exists(d, op.nodeId)) fail(op, 'id is taken');
      if (!d.segments[op.segmentId]) fail(op, 'no such segment');
      d.nodes[op.nodeId] = {
        id: op.nodeId,
        kind: 'leaf',
        segmentId: op.segmentId,
        ...(op.wordClass ? { wordClass: op.wordClass } : {}),
      };
      return;

    case 'class.set': {
      const n = d.nodes[op.nodeId];
      if (n?.kind !== 'leaf' && n?.kind !== 'implicit') fail(op, 'not a leaf or implicit node');
      const leaf = n as Extract<Node, { kind: 'leaf' | 'implicit' }>;
      if (op.wordClass) leaf.wordClass = op.wordClass;
      else delete leaf.wordClass;
      return;
    }

    case 'implicit.create': {
      if (exists(d, op.nodeId)) fail(op, 'id is taken');
      const n: ImplicitNode = { id: op.nodeId, kind: 'implicit', implicitKind: op.implicitKind };
      if (op.necessity) n.necessity = op.necessity;
      if (op.text) n.text = op.text;
      if (op.wordClass) n.wordClass = op.wordClass;
      if (op.anchor) n.anchor = op.anchor;
      d.nodes[op.nodeId] = n;
      return;
    }

    case 'group': {
      if (exists(d, op.nodeId)) fail(op, 'id is taken');
      if (!op.childIds.length) fail(op, 'nothing to group');
      if (op.edgeIds.length !== op.childIds.length) fail(op, 'need one edge id per child');
      // The group takes the first child's place (or becomes a root if that child was one).
      // The group takes the place of its first child that has one (a new implied word has none).
      const firstChild =
        op.childIds.find((id) => edgesTo(d, id).length > 0 || d.roots.includes(id)) ??
        (op.childIds[0] as Id);
      const place = edgesTo(d, firstChild)[0];
      const wasRoot = d.roots.indexOf(firstChild);
      const roles = op.childIds.map((id, i) => {
        if (!d.nodes[id]) fail(op, `no node ${id}`);
        return op.roles?.[i] !== undefined
          ? (op.roles[i] as TermId | null)
          : (edgesTo(d, id)[0]?.edge.role ?? null);
      });
      const quals = op.childIds.map((id) => edgesTo(d, id)[0]?.edge.qualifiers);
      const before = place
        ? place.parent.children
            .slice(0, place.index)
            .filter((e) => !op.childIds.includes(e.childId ?? '')).length
        : 0;
      // Children leave their old parents (their edge ids may be reused for the new edges).
      for (const id of op.childIds) {
        for (const p of compositions(d)) p.children = p.children.filter((e) => e.childId !== id);
      }
      const group: CompositionNode = {
        id: op.nodeId,
        kind: 'composition',
        construction: op.construction ?? null,
        children: op.childIds.map((childId, i) => {
          const e: RoleEdge = { id: op.edgeIds[i] as Id, childId, role: roles[i] ?? null };
          const q = quals[i];
          if (q?.length) e.qualifiers = [...q];
          return e;
        }),
      };
      const defaults = constructionOf(op.construction)?.facets;
      if (defaults) group.facets = { ...defaults };
      d.nodes[op.nodeId] = group;
      if (place) {
        const parent = d.nodes[place.parent.id] as CompositionNode;
        const edgeId = op.parentEdgeId ?? `${op.nodeId}:e`;
        if (exists(d, edgeId) || findEdge(d, edgeId)) fail(op, `edge id ${edgeId} is taken`);
        // Insert where the first child was, counting only the edges that stayed before it.
        parent.children.splice(Math.min(before, parent.children.length), 0, {
          id: edgeId,
          childId: op.nodeId,
          role: null,
        });
      } else if (wasRoot >= 0) {
        d.roots = d.roots.filter((r) => !op.childIds.includes(r));
        d.roots.splice(Math.min(wasRoot, d.roots.length), 0, op.nodeId);
      }
      return;
    }

    case 'ungroup': {
      const g = d.nodes[op.nodeId];
      if (g?.kind !== 'composition') fail(op, 'not a group');
      const comp = g as CompositionNode;
      const holders = edgesTo(d, op.nodeId);
      if (holders.length > 1) fail(op, 'the group is shared by alternatives');
      const holder = holders[0];
      const moving = comp.children.filter((e) => e.childId);
      if (holder) {
        const parent = d.nodes[holder.parent.id] as CompositionNode;
        const edges: RoleEdge[] = moving.map((e) => ({ id: e.id, childId: e.childId, role: null }));
        parent.children.splice(holder.index, 1, ...edges);
      } else {
        const at = d.roots.indexOf(op.nodeId);
        if (at >= 0) d.roots.splice(at, 1, ...moving.map((e) => e.childId as Id));
      }
      delete d.nodes[op.nodeId];
      dropRelationsOf(d, new Set([op.nodeId]));
      return;
    }

    case 'construction.set': {
      const n = d.nodes[op.nodeId];
      if (n?.kind !== 'composition') fail(op, 'not a group');
      const comp = n as CompositionNode;
      const oldDefaults = constructionOf(comp.construction)?.facets ?? {};
      const newDefaults = constructionOf(op.construction)?.facets ?? {};
      // Facets still at the old construction's default follow the new one; user edits stay.
      const facets: Record<string, string> = {};
      for (const [k, v] of Object.entries(comp.facets ?? {})) {
        if (oldDefaults[k] !== v) facets[k] = v;
      }
      for (const [k, v] of Object.entries(newDefaults)) if (!(k in facets)) facets[k] = v;
      comp.construction = op.construction;
      if (Object.keys(facets).length) comp.facets = facets;
      else delete comp.facets;
      return;
    }

    case 'role.set': {
      const e = findEdge(d, op.edgeId) ?? fail(op, 'no such edge');
      e.edge.role = op.role;
      return;
    }
    case 'qualifiers.set': {
      const e = findEdge(d, op.edgeId) ?? fail(op, 'no such edge');
      if (op.qualifiers.length) e.edge.qualifiers = [...op.qualifiers];
      else delete e.edge.qualifiers;
      return;
    }
    case 'position.set': {
      const e = findEdge(d, op.edgeId) ?? fail(op, 'no such edge');
      if (op.position) e.edge.position = op.position;
      else delete e.edge.position;
      return;
    }

    case 'slot.add': {
      const p = d.nodes[op.parentId];
      if (p?.kind !== 'composition') fail(op, 'not a group');
      if (findEdge(d, op.edgeId)) fail(op, 'edge id is taken');
      const comp = p as CompositionNode;
      comp.children.splice(op.index ?? comp.children.length, 0, {
        id: op.edgeId,
        childId: null,
        role: op.role,
      });
      return;
    }
    case 'slot.fill': {
      const e = findEdge(d, op.edgeId) ?? fail(op, 'no such edge');
      if (!d.nodes[op.childId]) fail(op, 'no such node');
      // Unlinking a child already in this slot would remove the slot itself.
      if (e.edge.childId === op.childId) return;
      unlink(d, op.childId);
      e.edge.childId = op.childId;
      return;
    }

    case 'slot.remove': {
      const e = findEdge(d, op.edgeId) ?? fail(op, 'no such edge');
      if (e.edge.childId !== null) fail(op, 'only an empty slot can be removed');
      (d.nodes[e.parent.id] as CompositionNode).children.splice(e.index, 1);
      return;
    }

    case 'reparent': {
      if (!d.nodes[op.nodeId]) fail(op, 'no such node');
      const old = edgesTo(d, op.nodeId)[0];
      const keepRole = old?.edge.role ?? null;
      const keepId = old?.edge.id;
      for (const p of compositions(d))
        p.children = p.children.filter((e) => e.childId !== op.nodeId);
      d.roots = d.roots.filter((r) => r !== op.nodeId);
      if (op.newParentId === null) {
        d.roots.push(op.nodeId);
        return;
      }
      const np = d.nodes[op.newParentId];
      if (np?.kind !== 'composition') fail(op, 'the new parent is not a group');
      const comp = np as CompositionNode;
      const edgeId = op.edgeId ?? keepId ?? fail(op, 'need an edge id');
      const edge: RoleEdge = {
        id: edgeId,
        childId: op.nodeId,
        role: op.role !== undefined ? op.role : keepRole,
      };
      comp.children.splice(op.index ?? comp.children.length, 0, edge);
      return;
    }

    case 'node.delete': {
      const n = d.nodes[op.nodeId] ?? fail(op, 'no such node');
      const gone = new Set<Id>();
      const collect = (id: Id) => {
        const x = d.nodes[id];
        if (!x || gone.has(id)) return;
        gone.add(id);
        if (op.mode === 'cascade') {
          if (x.kind === 'composition')
            for (const e of x.children) if (e.childId) collect(e.childId);
          if (x.kind === 'choice') for (const a of x.alternatives) collect(a.nodeId);
        }
      };
      collect(op.nodeId);
      if (op.mode === 'promoteChildren' && n.kind === 'composition') {
        const holder = edgesTo(d, n.id)[0];
        const moving = n.children.filter((e) => e.childId).map((e) => ({ ...e, role: null }));
        if (holder)
          (d.nodes[holder.parent.id] as CompositionNode).children.splice(
            holder.index,
            1,
            ...moving,
          );
        else {
          const at = d.roots.indexOf(n.id);
          if (at >= 0) d.roots.splice(at, 1, ...moving.map((e) => e.childId as Id));
        }
      }
      for (const id of gone) {
        unlink(d, id);
        delete d.nodes[id];
      }
      // Choices left without alternatives are removed too (I6).
      for (const c of Object.values(d.nodes)) {
        if (c.kind === 'choice' && c.alternatives.length === 0) {
          unlink(d, c.id);
          delete d.nodes[c.id];
          gone.add(c.id);
        }
      }
      for (const rd of Object.values(d.readings ?? {})) {
        for (const [c, a] of Object.entries(rd.select)) {
          const ch = d.nodes[c];
          if (ch?.kind !== 'choice' || !ch.alternatives.some((x) => x.id === a))
            delete rd.select[c];
        }
      }
      dropRelationsOf(d, gone);
      return;
    }

    case 'attr.set': {
      const t = targetOf(d, op, op.target);
      if ('kind' in t) {
        if (op.value === undefined) {
          if (t.attrs) delete t.attrs[op.attr];
          if (t.attrs && !Object.keys(t.attrs).length) delete t.attrs;
        } else {
          t.attrs ??= {};
          t.attrs[op.attr] = op.value;
        }
      } else if (op.attr === 'attr/position') {
        // The only edge attribute is the position (attributes.yaml, `on: edge`).
        if (op.value) t.position = op.value as Position;
        else delete t.position;
      } else fail(op, 'edges carry no attributes but the position');
      return;
    }

    case 'facet.set': {
      const n = d.nodes[op.nodeId];
      if (n?.kind !== 'composition') fail(op, 'not a group');
      const comp = n as CompositionNode;
      if (op.value === undefined) {
        if (comp.facets) delete comp.facets[op.facet];
        if (comp.facets && !Object.keys(comp.facets).length) delete comp.facets;
      } else {
        comp.facets ??= {};
        comp.facets[op.facet] = op.value;
      }
      return;
    }

    case 'relation.add':
      if (exists(d, op.relation.id)) fail(op, 'id is taken');
      d.relations[op.relation.id] = op.relation;
      return;
    case 'relation.remove':
      if (!d.relations[op.relationId]) fail(op, 'no such relation');
      delete d.relations[op.relationId];
      dropRelationsOf(d, new Set());
      return;

    case 'choice.wrap': {
      if (!d.nodes[op.nodeId]) fail(op, 'no such node');
      if (exists(d, op.choiceId)) fail(op, 'id is taken');
      for (const p of compositions(d))
        for (const e of p.children) if (e.childId === op.nodeId) e.childId = op.choiceId;
      d.roots = d.roots.map((r) => (r === op.nodeId ? op.choiceId : r));
      d.nodes[op.choiceId] = {
        id: op.choiceId,
        kind: 'choice',
        ...(op.label ? { label: op.label } : {}),
        alternatives: [{ id: op.alternativeId, nodeId: op.nodeId }],
      };
      return;
    }
    case 'choice.addAlternative': {
      const c = d.nodes[op.choiceId];
      if (c?.kind !== 'choice') fail(op, 'not a choice');
      if (!d.nodes[op.alternative.nodeId]) fail(op, 'no such node');
      (c as Extract<Node, { kind: 'choice' }>).alternatives.push(op.alternative);
      return;
    }
    case 'choice.removeAlternative': {
      const c = d.nodes[op.choiceId];
      if (c?.kind !== 'choice') fail(op, 'not a choice');
      const ch = c as Extract<Node, { kind: 'choice' }>;
      if (ch.alternatives.length <= 1) fail(op, 'a choice keeps at least one alternative');
      ch.alternatives = ch.alternatives.filter((a) => a.id !== op.alternativeId);
      for (const rd of Object.values(d.readings ?? {})) {
        if (rd.select[op.choiceId] === op.alternativeId) delete rd.select[op.choiceId];
      }
      return;
    }
    case 'reading.set':
      d.readings ??= {};
      d.readings[op.reading.id] = op.reading;
      return;
    case 'reading.remove':
      if (d.readings) delete d.readings[op.readingId];
      if (d.readings && !Object.keys(d.readings).length) delete d.readings;
      return;

    case 'override.add': {
      const t = targetOf(d, op, op.target);
      t.overrides = [
        ...(t.overrides ?? []).filter((o) => o.rule !== op.override.rule),
        op.override,
      ];
      return;
    }
    case 'override.remove': {
      const t = targetOf(d, op, op.target);
      t.overrides = (t.overrides ?? []).filter((o) => o.rule !== op.rule);
      if (!t.overrides.length) delete t.overrides;
      return;
    }
  }
}
