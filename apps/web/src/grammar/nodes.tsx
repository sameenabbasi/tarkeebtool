import { GRAPH_AR_PX, GRAPH_DASH, graphEdgePath } from '@tarkeeb/core';
import {
  EdgeLabelRenderer,
  type EdgeProps,
  Handle,
  type Node,
  type NodeProps,
  NodeToolbar,
  Position,
} from '@xyflow/react';
import { type CSSProperties, useState } from 'react';
import { Icon } from '../ui/Icon.tsx';
import { DUR, usePresence } from '../ui/motion.ts';
import type { GEdgeData, GGroupData, GNodeData, GraphFlowEdge } from './flow.ts';
import styles from './Graph.module.css';
import { actionOf, showsLinks, useGraphUi } from './GraphUi.tsx';

/** The lines of a node's details card: its title without the id and the English already shown. */
function detailLines(title: string, en: string | undefined): { id: string; lines: string[] } {
  const [id = '', ...rest] = title.split('\n');
  return { id, lines: rest.filter((l) => l && l !== en) };
}

/**
 * A node of the grammar graph: a button (its click opens a construction, opens the node in place
 * or, in a focus view, walks to it; in the Ṣarf view a word class shows its links and a verb form
 * its principal parts), sized by core so the canvas and the SVG share one layout. Hovering or
 * focusing it dims what it is not linked to and shows its details card: under `(hover: hover)`,
 * or on a focus a key moved (a tap never leaves a card up). A focus view's placeholder ("Takes
 * nothing") is no button: there is nothing to do with it.
 */
export function GraphNode({ id, data }: NodeProps<Node<GNodeData, 'gnode'>>) {
  const { g, box } = data;
  const ui = useGraphUi();
  const [keyed, setKeyed] = useState(false);
  const dim = ui.lit !== null && !ui.lit.nodes.has(id);
  const card = usePresence(ui.hovered === id && !g.placeholder && (ui.cards || keyed), DUR.fast);
  const focus = ui.view.kind === 'focus';
  const action = actionOf(g, ui.view);
  const links = showsLinks(g, ui.view);
  const { id: termId, lines } = detailLines(g.title, g.en);
  const name = [g.ar, g.en, g.sub].filter(Boolean).join(' — ');
  const style = {
    width: box.w,
    height: box.h,
    '--g-ar': `${GRAPH_AR_PX[g.kind]}px`,
  } as CSSProperties;
  const handles = (
    <Handle
      type="target"
      position={Position.Right}
      isConnectable={false}
      className={styles.handle}
    />
  );
  const source = (
    <Handle
      type="source"
      position={Position.Left}
      isConnectable={false}
      className={styles.handle}
    />
  );
  if (g.placeholder)
    // An empty side ("Takes nothing"): dashed, muted, nothing to click.
    return (
      <>
        {handles}
        <div
          className={`${styles.node} m-graph-dim`}
          data-kind={g.kind}
          data-placeholder=""
          data-dim={dim || undefined}
          style={style}
        >
          {box.en.map((l) => (
            <span key={l} className={styles.en}>
              {l}
            </span>
          ))}
        </div>
        {source}
      </>
    );
  return (
    <>
      {handles}
      <button
        type="button"
        className={`${styles.node} m-graph-dim m-state`}
        data-kind={g.kind}
        data-case={g.colour}
        data-head={g.head || undefined}
        data-dashed={g.dashed || undefined}
        data-action={action ? '' : undefined}
        data-dim={dim || undefined}
        data-centre={(focus && g.side === 'centre') || undefined}
        data-asked={ui.asked.has(id) || undefined}
        data-chosen={(g.bab && ui.chosen === g.bab) || undefined}
        style={style}
        aria-label={
          focus && action === 'walk to it'
            ? `${name}; Enter walks to it`
            : name + (action ? `. Click to ${action}.` : '')
        }
        aria-current={focus && g.side === 'centre' ? 'true' : undefined}
        aria-keyshortcuts={links ? 'F' : undefined}
        aria-expanded={g.bab ? ui.chosen === g.bab : g.toggle ? g.toggle.open : undefined}
        onClick={() => ui.activate(g)}
        onPointerEnter={() => {
          ui.hover(id);
          ui.intent(g);
        }}
        onPointerLeave={() => ui.hover(null)}
        onFocus={(e) => {
          ui.hover(id);
          ui.intent(g);
          const byKey = e.currentTarget.matches(':focus-visible');
          setKeyed(byKey);
          if (byKey) ui.reveal(id);
        }}
        onBlur={() => {
          setKeyed(false);
          ui.hover(null);
        }}
      >
        <span lang="ar" dir="rtl" className={styles.ar}>
          {g.ar}
        </span>
        {box.en.map((l) => (
          <span key={l} className={styles.en}>
            {l}
          </span>
        ))}
        {g.sub && <span className={styles.sub}>{g.sub}</span>}
      </button>
      {source}
      {card.mounted && (
        <NodeToolbar isVisible position={Position.Top} offset={8}>
          <div className={styles.card} data-motion="pop" data-state={card.state} role="tooltip">
            <div className={styles.cardHead}>
              <span lang="ar" dir="rtl" className={styles.cardAr}>
                {g.ar}
              </span>
              {g.en && <span className={styles.cardEn}>{g.en}</span>}
            </div>
            {lines.map((l) => (
              <p key={l} className={styles.cardLine}>
                {l}
              </p>
            ))}
            <p className={styles.cardMeta}>
              <code>{termId}</code>
              {action && <span>Click to {action}</span>}
              {links && (
                <span>
                  <kbd className={styles.cardKey}>f</kbd> · show its links
                </span>
              )}
            </p>
          </div>
        </NodeToolbar>
      )}
    </>
  );
}

/** A box around nodes that belong together: what a construction fills, or an open role family. */
export function GraphGroup({ data, width, height }: NodeProps<Node<GGroupData, 'ggroup'>>) {
  const { group } = data;
  const ui = useGraphUi();
  const title = (
    <>
      {group.ar && (
        <span lang="ar" dir="rtl" className={styles.groupAr}>
          {group.ar}
        </span>
      )}
      {group.en && <span className={styles.groupEn}>{group.en}</span>}
    </>
  );
  return (
    <div className={styles.group} data-kind={group.kind} style={{ width, height }}>
      {group.kind === 'family' ? (
        <button
          type="button"
          className={`${styles.groupHead} m-state`}
          aria-label={`${group.ar ?? ''} — ${group.en ?? ''}. Click to hide its roles.`}
          onClick={() => ui.closeFamily(group.id)}
        >
          {title}
          <Icon name="collapse" size={16} className={styles.groupIcon} />
        </button>
      ) : (
        <div className={styles.groupHead}>{title}</div>
      )}
    </div>
  );
}

/** An edge along ELK's own route (not between React Flow's handles), with its label if any. */
export function ElkEdge({ id, data }: EdgeProps<GraphFlowEdge>) {
  const ui = useGraphUi();
  if (!data) return null;
  const d = data as GEdgeData;
  const dim = ui.lit !== null && !ui.lit.edges.has(id);
  const dash = GRAPH_DASH[d.line];
  return (
    <>
      <path
        d={graphEdgePath(d.points)}
        className={`${styles.edge} m-graph-dim`}
        data-dim={dim || undefined}
        data-path={ui.path?.has(id) || undefined}
        style={{ stroke: d.colour, strokeDasharray: dash || undefined }}
        markerEnd={`url(#${d.marker})`}
      >
        {d.title && <title>{d.title}</title>}
      </path>
      {d.label && (
        <EdgeLabelRenderer>
          <div
            className={`${styles.edgeLabel} m-graph-dim`}
            data-dim={dim || undefined}
            lang="ar"
            dir="rtl"
            style={{
              transform: `translate(${d.label.x}px, ${d.label.y}px)`,
              width: d.label.w,
              height: d.label.h,
              color: d.labelColour,
            }}
          >
            {d.label.lines.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
