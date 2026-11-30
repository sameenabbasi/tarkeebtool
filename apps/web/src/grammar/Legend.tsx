import {
  GRAPH_AR_PX,
  GRAPH_DASH,
  type GraphLegendEntry,
  type GraphLegendVariant,
  graphLegend,
} from '@tarkeeb/core';
import type { CSSProperties } from 'react';
import styles from './GrammarPage.module.css';
import graph from './Graph.module.css';
import { GEOMETRY } from './geometry.ts';

/**
 * The key to a view: the same rows as the SVG's legend (the map's, the overview's or the Ṣarf
 * view's), plus, on the map, its folded families.
 */
export function Legend({ variant }: { variant: GraphLegendVariant }) {
  const rows = graphLegend(variant);
  if (variant === 'grammar')
    rows.splice(1, 0, [
      'On this page',
      [
        {
          node: {
            id: 'legend-family',
            key: 'legend-family',
            kind: 'family',
            ar: 'العمد',
            colour: 'raf',
            title: '',
          },
          label: 'a role family, folded (click to open)',
        },
        {
          node: {
            id: 'legend-class',
            key: 'legend-class',
            kind: 'class',
            ar: 'اسم',
            sub: '+12 subclasses',
            colour: 'none',
            title: '',
          },
          label: 'a word class with its subclasses folded',
        },
      ],
    ]);
  return (
    <dl className={styles.legend} style={GEOMETRY}>
      {rows.map(([caption, entries]) => (
        <div key={caption} className={styles.legendRow}>
          <dt className={styles.legendCaption}>{caption}</dt>
          {entries.map((e) => (
            <dd key={e.label} className={styles.legendEntry}>
              <Sample entry={e} />
              {e.label}
            </dd>
          ))}
        </div>
      ))}
    </dl>
  );
}

function Sample({ entry }: { entry: GraphLegendEntry }) {
  const n = entry.node;
  if (n)
    return (
      <span
        aria-hidden="true"
        className={`${graph.node} ${styles.legendChip}`}
        data-kind={n.kind}
        data-case={n.colour}
        data-dashed={n.dashed || undefined}
        style={{ '--g-ar': `${GRAPH_AR_PX[n.kind]}px` } as CSSProperties}
      >
        <span lang="ar" dir="rtl" className={graph.ar}>
          {n.ar}
        </span>
        {n.sub && <span className={graph.sub}>{n.sub}</span>}
      </span>
    );
  const dash = entry.line ? GRAPH_DASH[entry.line] : '';
  return (
    <svg aria-hidden="true" className={styles.legendLine} viewBox="0 0 40 10">
      <path d="M0,5 h34" strokeDasharray={dash || undefined} />
      <path d="M32,1 L40,5 L32,9 z" className={styles.legendArrow} />
    </svg>
  );
}
