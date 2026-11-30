import type { GNode, GraphView } from '@tarkeeb/core';
import { createContext, useContext } from 'react';
import { termOfNode } from './search.ts';

/** What the canvas's nodes and edges need from it, without passing it through React Flow data. */
export interface GraphUi {
  view: GraphView;
  /** The node under the pointer or keyboard focus, whose details card shows. */
  hovered: string | null;
  /**
   * What stays lit while the rest dims; null when nothing is: the hovered node's neighbourhood,
   * else an answer's path (pinned while the answer shows; hover overrides it).
   */
  lit: { nodes: ReadonlySet<string>; edges: ReadonlySet<string> } | null;
  /** The links of an answer's path, drawn thicker (focus view). */
  path: ReadonlySet<string> | null;
  /** The nodes standing for the asked term: the selected ring, dashed (focus view). */
  asked: ReadonlySet<string>;
  /** The verb form whose principal parts are open beside the canvas (Ṣarf view): its ring. */
  chosen: string | null;
  /** Details cards only where a pointer hovers (`(hover: hover)`) or a key moved focus. */
  cards: boolean;
  hover(id: string | null): void;
  /** A click (or Enter) on a node: open its construction, open or close it in place, or walk. */
  activate(g: GNode): void;
  closeFamily(id: string): void;
  /** The pointer or focus is on a node: lay out what clicking it would show, ahead of time. */
  intent(g: GNode): void;
  /** Keeps a focused node in view (keyboard). */
  reveal(id: string): void;
}

export const GraphUiContext = createContext<GraphUi | null>(null);

export function useGraphUi(): GraphUi {
  const ui = useContext(GraphUiContext);
  if (!ui) throw new Error('useGraphUi outside GraphUiContext');
  return ui;
}

const sameView = (a: GraphView, b: GraphView) =>
  a.kind === b.kind &&
  (a.kind === 'map' ||
    a.kind === 'overview' ||
    a.kind === 'sarf' ||
    (b as { id?: string }).id === a.id);

/** What a click on the node does, in words (its details card and accessible name). */
export function actionOf(g: GNode, view: GraphView): string | undefined {
  if (g.placeholder) return undefined;
  if (view.kind === 'focus') {
    // In a term's links every node walks to its term; a toggle opens or closes in place.
    if (g.toggle) return 'open or close';
    if (g.side === 'centre') return undefined;
    return termOfNode(g) ? 'walk to it' : undefined;
  }
  // The Ṣarf view: a verb form opens its principal parts, a word class its links.
  if (g.bab) return 'see its principal parts';
  if (g.to?.kind === 'focus') return 'show its links';
  if (g.toggle?.kind === 'family') return g.toggle.open ? 'hide its roles' : 'show its roles';
  if (g.toggle?.kind === 'class')
    return g.toggle.open ? 'hide its subclasses' : 'show its subclasses';
  if (g.to && !sameView(g.to, view)) return 'open its diagram';
  return undefined;
}

/**
 * Does `f` show this node's links? On the map, the overview and a construction: any node that
 * stands for a term. In a focus view a click already walks, except on a toggle (a category or a
 * word class that opens in place), where `f` still walks to it.
 */
export function showsLinks(g: GNode, view: GraphView): boolean {
  const t = termOfNode(g);
  if (!t) return false;
  if (view.kind !== 'focus') return true;
  return Boolean(g.toggle) && t !== view.id;
}
