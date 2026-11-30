/** What each view draws and says about itself (title, explanation, links), and where its file lives. */

import type { Construction } from '../registry/index.ts';
import {
  categoryOf,
  constructionOf,
  facetOf,
  findValue,
  registry,
  roleOf,
  slugOf,
} from '../registry/index.ts';
import { focusGraph } from './focus.ts';
import {
  arLabel,
  constructionGraph,
  type Graph,
  type GraphView,
  grammarGraph,
  KIND_EN,
  type MapOpen,
  ORIGIN_EN,
  overviewGraph,
} from './model.ts';
import { sarfCounts, sarfGraph } from './sarf.ts';
import { focusSummary, graphTermOf } from './uses.ts';

/** The graph a view draws. `open` applies to the map and the focus view. */
export function viewGraph(view: GraphView, open?: MapOpen): Graph {
  if (view.kind === 'map') return grammarGraph(open);
  if (view.kind === 'overview') return overviewGraph();
  if (view.kind === 'focus') return focusGraph(view.id, open);
  if (view.kind === 'sarf') return sarfGraph();
  const cx = constructionOf(view.id);
  if (!cx) throw new Error(`Unknown construction: ${view.id}`);
  return constructionGraph(cx);
}

export interface ViewText {
  title: string;
  /** Explanation lines under the title. */
  subtitle: string[];
  legend: 'grammar' | 'overview' | 'sarf' | null;
  links: [label: string, to: GraphView][];
}

/** `tarkib-registry v0.4.1`. */
export const registryLabel = () => `${registry.name ?? 'tarkib-registry'} v${registry.version}`;

/** `38 constructions · 112 roles in 8 families · …`. */
export const registryCounts = () =>
  `${registry.constructions.length} constructions · ${registry.roles.length} roles in ${registry.families.length} families · ${registry.categories.length} categories · ${registry.classes.length} word classes`;

function facetLine(cx: Construction): string | undefined {
  const parts = Object.entries(cx.facets ?? {}).map(([fid, v]) => {
    const facet = facetOf(fid);
    const val = findValue(facet?.values, v);
    return `${facet?.en ?? slugOf(fid)}: ${val ? `${val.ar} (${val.en ?? v})` : v}`;
  });
  return parts.length ? `Facets — ${parts.join(' · ')}` : undefined;
}

/** The construction a derived one is built from, with its slot mapping, as one line. */
export function derivedLine(cx: Construction): string | undefined {
  if (!cx.derived_from) return undefined;
  const base = constructionOf(cx.derived_from.cx);
  const map = Object.entries(cx.derived_from.map)
    // Inside an Arabic run the list reads right to left, so the arrow points left.
    .map(([a, b]) => `${arLabel(roleOf(`role/${a}`))} ← ${arLabel(roleOf(`role/${b}`))}`)
    .join('، ');
  return `Derived from ${arLabel(base)} (${cx.derived_from.cx}): ${map}`;
}

/** The lines under a construction's title: id, kind, what it fills, facets, base, content model. */
export function constructionLines(cx: Construction): string[] {
  const fills = cx.category?.startsWith('cat/')
    ? `${categoryOf(cx.category)?.ar} (${slugOf(cx.category)})`
    : (cx.category ?? 'none (root)');
  const lines = [
    `${cx.id} · ${KIND_EN[cx.kind]} · ${ORIGIN_EN[cx.origin]} · fills: ${fills} · order: ${cx.order}`,
  ];
  const fl = facetLine(cx);
  if (fl) lines.push(fl);
  const dl = derivedLine(cx);
  if (dl) lines.push(dl);
  lines.push(`Content model: ${cx.content}`);
  return lines;
}

export function viewText(view: GraphView): ViewText {
  if (view.kind === 'map')
    return {
      title: `Grammar map — ${registryLabel()}`,
      subtitle: [
        registryCounts(),
        'Right to left: constructions, grouped by the slot category they fill → their role slots (content model), grouped by family →',
        'what each role accepts: a category, a construction or a word class → the word-class tree.',
        'Recursion: a role that accepts a category (e.g. جملة) takes any construction in the group of that name on the right.',
        'Hover a node for its ID and definition; click a construction to open its own diagram.',
      ],
      legend: 'grammar',
      links: [
        ['Overview', { kind: 'overview' }],
        ['Word forms', { kind: 'sarf' }],
      ],
    };
  if (view.kind === 'overview')
    return {
      title: `Constructions overview — ${registryLabel()}`,
      subtitle: [
        'Right to left: each construction → the categories its slots take; the label lists the roles that take it.',
        'Recursion: a category on the left is filled by the constructions in the group of the same name on the right.',
        'Word classes fold into their category (حرف, فعل…). Click a construction to open its own diagram.',
      ],
      legend: 'overview',
      links: [
        ['Full grammar map', { kind: 'map' }],
        ['Word forms', { kind: 'sarf' }],
      ],
    };
  if (view.kind === 'sarf')
    return {
      title: `Word forms (ṣarf) — ${registryLabel()}`,
      subtitle: [
        sarfCounts(),
        'Three bands, each read right to left: verbs (فعل) → simple and enhanced → the verb forms, each its model verb with its letter or numeral;',
        'nouns (اسم) → underived, source noun, derived → the word classes of each kind;',
        'each declension class → its sign in each state, in the state’s colour; an attached class (ملحق) points to the class whose signs it takes.',
        'Hover a node for its ID and notes.',
      ],
      legend: 'sarf',
      links: [
        ['Full grammar map', { kind: 'map' }],
        ['Overview', { kind: 'overview' }],
      ],
    };
  if (view.kind === 'focus') {
    const t = graphTermOf(view.id);
    if (!t) throw new Error(`Unknown term: ${view.id}`);
    const links: [string, GraphView][] = [
      ['Full grammar map', { kind: 'map' }],
      ['Overview', { kind: 'overview' }],
    ];
    if (t.kind === 'cx') links.push(['Its diagram', { kind: 'construction', id: t.id }]);
    return {
      title: t.en ? `${t.ar} — ${t.en}` : t.ar,
      subtitle: [focusSummary(t.id), ...(t.definition ? [t.definition] : [])],
      legend: null,
      links,
    };
  }
  const cx = constructionOf(view.id);
  if (!cx) throw new Error(`Unknown construction: ${view.id}`);
  const links: [string, GraphView][] = [
    ['Overview', { kind: 'overview' }],
    ['Full grammar map', { kind: 'map' }],
  ];
  if (cx.derived_from)
    links.push([
      `Base: ${slugOf(cx.derived_from.cx)}`,
      { kind: 'construction', id: cx.derived_from.cx },
    ]);
  return {
    title: `${arLabel(cx)} — ${cx.en ?? ''}`,
    subtitle: constructionLines(cx),
    legend: null,
    links,
  };
}

/**
 * A view's file name in the `npm run graph` output folder, relative to that folder. A focus view
 * is `focus/<kind>-<slug>.svg` (`focus/role-majrur.svg`): slugs repeat across kinds.
 */
export function viewFile(view: GraphView): string {
  if (view.kind === 'map') return 'grammar.svg';
  if (view.kind === 'overview') return 'overview.svg';
  if (view.kind === 'sarf') return 'sarf.svg';
  if (view.kind === 'focus')
    return `focus/${graphTermOf(view.id)?.kind ?? 'term'}-${slugOf(view.id)}.svg`;
  return `constructions/${slugOf(view.id)}.svg`;
}

/** Resolves a link from one view's drawing to another view; undefined draws no link. */
export type ViewLink = (to: GraphView, from: GraphView) => string | undefined;

/** Links between the files of the `npm run graph` folder (constructions and focus views sit in subfolders). */
export const fileLink: ViewLink = (to, from) => {
  const file = viewFile(to);
  const from_ = viewFile(from);
  const dir = from_.slice(0, from_.lastIndexOf('/') + 1);
  if (!dir) return file;
  return file.startsWith(dir) ? file.slice(dir.length) : `../${file}`;
};
