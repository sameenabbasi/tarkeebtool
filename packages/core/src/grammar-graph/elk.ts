/**
 * The grammar graph ↔ ELK JSON. Core never loads elkjs: callers pass an engine (`elk.bundled.js`
 * in the script, a web worker in the app) with the one method used here.
 */
import {
  type Box,
  box,
  GROUP_TITLE,
  groupTitleWidth,
  LABEL_LINE,
  LABEL_PX,
  textWidth,
  wrapArabicList,
} from './metrics.ts';
import type { GEdge, GGroup, GNode, Graph } from './model.ts';

// The parts of ELK's JSON format this module writes and reads.
export interface ElkPoint {
  x: number;
  y: number;
}
export interface ElkLabelJson {
  id?: string;
  text?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}
export interface ElkSectionJson {
  startPoint: ElkPoint;
  endPoint: ElkPoint;
  bendPoints?: ElkPoint[];
}
export interface ElkEdgeJson {
  id: string;
  sources: string[];
  targets: string[];
  labels?: ElkLabelJson[];
  sections?: ElkSectionJson[];
}
export interface ElkNodeJson {
  id: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  layoutOptions?: Record<string, string>;
  children?: ElkNodeJson[];
  edges?: ElkEdgeJson[];
}
/** An ELK instance, or anything with its `layout`. */
export interface ElkEngine {
  layout(graph: ElkNodeJson): Promise<ElkNodeJson>;
}

export interface Placed {
  node: GNode;
  box: Box;
  x: number;
  y: number;
}
export interface PlacedGroup {
  group: GGroup;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface PlacedEdge {
  edge: GEdge;
  /** The route, absolute: start, bends, end. */
  points: ElkPoint[];
  label?: { x: number; y: number; w: number; h: number; lines: string[] };
}
export interface Layout {
  w: number;
  h: number;
  nodes: Placed[];
  groups: PlacedGroup[];
  edges: PlacedEdge[];
}

/** The ELK input for a graph, with what reading the result back needs. */
export interface ElkInput {
  root: ElkNodeJson;
  boxes: Map<string, Box>;
  labels: Map<string, string[]>;
}

export function toElk(g: Graph): ElkInput {
  const boxes = new Map(g.nodes.map((n) => [n.id, box(n)]));
  const inGroup = new Set(g.groups.flatMap((gr) => gr.members));
  const leaf = (n: GNode): ElkNodeJson => {
    const b = boxes.get(n.id) as Box;
    return { id: n.id, width: b.w, height: b.h };
  };
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const labels = new Map<string, string[]>();
  const edgeJson = (e: GEdge, i: number): ElkEdgeJson => {
    const id = `e${i}`;
    const out: ElkEdgeJson = { id, sources: [e.source], targets: [e.target] };
    if (e.label) {
      const lines = wrapArabicList(e.label, 180);
      labels.set(id, lines);
      const w = Math.max(...lines.map((l) => textWidth(l, LABEL_PX))) + 8;
      out.labels = [
        { id: `${id}l`, text: e.label, width: w, height: lines.length * LABEL_PX * LABEL_LINE + 4 },
      ];
    }
    return out;
  };
  const options: Record<string, string> = {
    'elk.algorithm': 'layered',
    'elk.direction': g.direction,
    'elk.edgeRouting': 'ORTHOGONAL',
    'elk.json.shapeCoords': 'ROOT',
    'elk.json.edgeCoords': 'ROOT',
    'elk.padding': '[top=24,left=24,bottom=24,right=24]',
    'elk.spacing.nodeNode': g.direction === 'DOWN' ? '28' : '14',
    'elk.layered.spacing.nodeNodeBetweenLayers': g.direction === 'DOWN' ? '64' : '90',
    'elk.spacing.edgeNode': '12',
    'elk.spacing.edgeEdge': '6',
    'elk.layered.spacing.edgeNodeBetweenLayers': '16',
    'elk.layered.spacing.edgeEdgeBetweenLayers': '6',
    'elk.edgeLabels.placement': 'CENTER',
    'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
    'elk.layered.considerModelOrder.strategy': g.keepOrder ? 'NODES_AND_EDGES' : 'NONE',
    'elk.randomSeed': '1',
  };
  if (g.keepOrder) options['elk.layered.crossingMinimization.forceNodeModelOrder'] = 'true';
  // Groups are laid out with their members in one pass (INCLUDE_CHILDREN), which ELK allows only
  // without model order. A graph that keeps its order and has groups (the Ṣarf view's bands) lays
  // each group out on its own instead, with the same options: its edges must stay inside it.
  const separate = Boolean(g.keepOrder && g.groups.length);
  if (g.groups.length && !separate) options['elk.hierarchyHandling'] = 'INCLUDE_CHILDREN';
  const groupOf = new Map(g.groups.flatMap((gr) => gr.members.map((m) => [m, gr.id] as const)));
  const groupEdges = new Map<string, ElkEdgeJson[]>();
  const rootEdges: ElkEdgeJson[] = [];
  g.edges.forEach((e, i) => {
    const inside = separate ? groupOf.get(e.source) : undefined;
    if (inside && groupOf.get(e.target) === inside) {
      const list = groupEdges.get(inside) ?? [];
      list.push(edgeJson(e, i));
      groupEdges.set(inside, list);
    } else rootEdges.push(edgeJson(e, i));
  });
  const children: ElkNodeJson[] = [
    ...g.nodes.filter((n) => !inGroup.has(n.id)).map(leaf),
    ...g.groups.map((gr) => ({
      id: gr.id,
      layoutOptions: {
        ...(separate ? options : {}),
        'elk.padding': `[top=${GROUP_TITLE},left=14,bottom=14,right=14]`,
        'elk.nodeSize.constraints': 'MINIMUM_SIZE',
        'elk.nodeSize.minimum': `(${Math.ceil(groupTitleWidth(gr) * 1.1) + 32}, 0)`,
      },
      children: gr.members.map((id) => leaf(byId.get(id) as GNode)),
      ...(groupEdges.has(gr.id) ? { edges: groupEdges.get(gr.id) } : {}),
    })),
  ];
  return {
    root: { id: 'root', layoutOptions: options, children, edges: rootEdges },
    boxes,
    labels,
  };
}

export function fromElk(g: Graph, input: ElkInput, res: ElkNodeJson): Layout {
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const groupById = new Map(g.groups.map((gr) => [gr.id, gr]));
  const nodes: Placed[] = [];
  const groups: PlacedGroup[] = [];
  // Edges sit at the root, or inside the group they belong to (`toElk`); `e<i>` is g.edges[i].
  const placedEdges: ElkEdgeJson[] = [...(res.edges ?? [])];
  const visit = (k: ElkNodeJson) => {
    const n = byId.get(k.id);
    if (n) nodes.push({ node: n, box: input.boxes.get(n.id) as Box, x: k.x ?? 0, y: k.y ?? 0 });
    const gr = groupById.get(k.id);
    if (gr) groups.push({ group: gr, x: k.x ?? 0, y: k.y ?? 0, w: k.width ?? 0, h: k.height ?? 0 });
    placedEdges.push(...(k.edges ?? []));
    for (const c of k.children ?? []) visit(c);
  };
  for (const c of res.children ?? []) visit(c);
  const index = (e: ElkEdgeJson) => Number(e.id.slice(1));
  const edges: PlacedEdge[] = placedEdges
    .sort((a, b) => index(a) - index(b))
    .map((e) => {
      const pts = (e.sections ?? []).flatMap((s) => [
        s.startPoint,
        ...(s.bendPoints ?? []),
        s.endPoint,
      ]);
      const l = e.labels?.[0];
      const lines = input.labels.get(e.id);
      return {
        edge: g.edges[index(e)] as GEdge,
        points: pts,
        label:
          l && lines
            ? { x: l.x ?? 0, y: l.y ?? 0, w: l.width ?? 0, h: l.height ?? 0, lines }
            : undefined,
      };
    });
  return { w: res.width ?? 0, h: res.height ?? 0, nodes, groups, edges };
}

/** Lays a graph out with the given engine. */
export async function layoutGraph(g: Graph, elk: ElkEngine): Promise<Layout> {
  const input = toElk(g);
  return fromElk(g, input, await elk.layout(input.root));
}
