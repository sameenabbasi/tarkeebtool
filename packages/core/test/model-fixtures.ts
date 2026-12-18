import { newDoc } from '../src/model/create.ts';
import type { CompositionNode, Node } from '../src/model/doc.ts';

/** Build small graphs directly, including the incomplete documents the editor checks. */
export function group(
  id: string,
  construction: string | null,
  ...slots: [childId: string | null, role: string | null][]
): CompositionNode {
  return {
    id,
    kind: 'composition',
    construction,
    children: slots.map(([childId, role], i) => ({ id: `${id}:${i}`, childId, role })),
  };
}

export function graph(root: Node, ...nodes: Node[]) {
  const doc = newDoc('');
  doc.nodes = Object.fromEntries([root, ...nodes].map((n) => [n.id, n]));
  doc.roots = [root.id];
  return doc;
}

/** A fresh two-word sentence, with direct access to its two leaves and their group. */
export function pair(text: string) {
  const doc = newDoc(text);
  const sentence = Object.values(doc.nodes).find(
    (n) => n.kind === 'composition' && !n.construction,
  );
  if (sentence?.kind !== 'composition' || sentence.children.length !== 2)
    throw new Error('expected a two-word sentence');
  const [firstEdge, secondEdge] = sentence.children;
  if (!firstEdge?.childId || !secondEdge?.childId) throw new Error('expected filled edges');
  const first = doc.nodes[firstEdge.childId];
  const second = doc.nodes[secondEdge.childId];
  if (first?.kind !== 'leaf' || second?.kind !== 'leaf') throw new Error('expected two leaves');
  return { doc, sentence, first, second, firstEdge, secondEdge };
}
