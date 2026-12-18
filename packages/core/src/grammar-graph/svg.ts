/**
 * A laid-out grammar graph as a standalone SVG document: the files `npm run graph` writes and the
 * app's "Download SVG". Colours are literal (from the token mirror), so the file opens anywhere.
 */
import { caseColours, gold, ink, semantic } from '../colour/tokens.ts';
import { type Construction, constructionOf } from '../registry/index.ts';
import type { ElkPoint, Layout, Placed, PlacedEdge, PlacedGroup } from './elk.ts';
import {
  AR_FONT,
  AR_LINE,
  AR_PX,
  box,
  EN_FONT,
  EN_LINE,
  EN_PX,
  GROUP_AR_PX,
  LABEL_LINE,
  LABEL_PX,
  PAD_Y,
  SUB_LINE,
  SUB_PX,
  textWidth,
} from './metrics.ts';
import {
  alsoAllowedIn,
  type GNode,
  type GraphLine,
  type GraphNodeKind,
  type GraphView,
  NEUTRAL,
  roleNodeOf,
} from './model.ts';
import { type ViewLink, viewText } from './views.ts';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f = (n: number) => Number(n.toFixed(1));

export const DASH: Record<GraphLine, string> = { solid: '', dashed: '6 4', dotted: '2 3' };

export interface NodeStyle {
  fill: string;
  stroke: string;
  text: string;
  rx: number;
  width: number;
}

export function nodeStyle(n: Pick<GNode, 'kind' | 'colour' | 'head'>): NodeStyle {
  switch (n.kind) {
    case 'cx':
      return { fill: gold[200], stroke: gold[800], text: ink, rx: 4, width: 2 };
    case 'role':
    case 'family': {
      const c = caseColours[n.colour];
      return {
        fill: c.fill,
        stroke: c.edge,
        text: n.colour === 'none' ? ink : c.text,
        rx: n.kind === 'family' ? 10 : 12,
        width: n.head || n.kind === 'family' ? 3 : 1.5,
      };
    }
    case 'cat':
      return { fill: '#FFFFFF', stroke: gold[700], text: ink, rx: 999, width: 1.5 };
    case 'class':
      return { fill: gold[50], stroke: gold[600], text: ink, rx: 4, width: 1 };
    case 'any':
      return { fill: gold[50], stroke: gold[800], text: ink, rx: 12, width: 1.5 };
    case 'ref':
      return { fill: gold[100], stroke: gold[800], text: ink, rx: 4, width: 1.5 };
    case 'bab':
      return { fill: gold[50], stroke: gold[700], text: ink, rx: 4, width: 1.5 };
    case 'branch':
      return { fill: gold[100], stroke: gold[700], text: ink, rx: 999, width: 1.5 };
    case 'decl':
      return { fill: gold[100], stroke: gold[800], text: ink, rx: 10, width: 2 };
    case 'sign': {
      const c = caseColours[n.colour];
      return {
        fill: c.fill,
        stroke: c.edge,
        text: n.colour === 'none' ? ink : c.text,
        rx: 4,
        width: 1.5,
      };
    }
  }
}

function nodeSvg(p: Placed, href: string | undefined): string {
  const { node: n, box: b } = p;
  const s = nodeStyle(n);
  const cx = p.x + b.w / 2;
  const arPx = AR_PX[n.kind];
  const out: string[] = [];
  out.push(`<title>${esc(n.title)}</title>`);
  out.push(
    `<rect x="${f(p.x)}" y="${f(p.y)}" width="${b.w}" height="${b.h}" rx="${Math.min(s.rx, b.h / 2)}" fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.width}"${n.dashed ? ' stroke-dasharray="5 4"' : ''}/>`,
  );
  // A node raised to the least height (metrics MIN_H) keeps its lines in the middle.
  const lines =
    PAD_Y * 2 + arPx * AR_LINE + b.en.length * EN_PX * EN_LINE + (n.sub ? SUB_PX * SUB_LINE : 0);
  let y = p.y + Math.max(0, (b.h - lines) / 2) + PAD_Y + arPx * 0.75;
  out.push(
    `<text x="${f(cx)}" y="${f(y)}" font-size="${arPx}"${n.kind === 'cx' ? ' font-weight="700"' : ''} fill="${s.text}" text-anchor="middle" dominant-baseline="central" direction="rtl">${esc(n.ar)}</text>`,
  );
  y += arPx * 0.75 + EN_PX * 0.2;
  for (const l of b.en) {
    y += EN_PX * 1.35;
    out.push(
      `<text x="${f(cx)}" y="${f(y - EN_PX * 0.3)}" font-family="${EN_FONT}" font-size="${EN_PX}" fill="${s.text}" fill-opacity="0.8" text-anchor="middle">${esc(l)}</text>`,
    );
  }
  if (n.sub) {
    y += SUB_PX * 1.6;
    out.push(
      `<text x="${f(cx)}" y="${f(y - SUB_PX * 0.35)}" font-family="${EN_FONT}" font-size="${SUB_PX}" font-weight="600" fill="${semantic.textMuted}" text-anchor="middle" letter-spacing="0.02em">${esc(n.sub)}</text>`,
    );
  }
  const body = out.join('');
  return href
    ? `<a href="${esc(href)}" xlink:href="${esc(href)}"><g class="node">${body}</g></a>`
    : `<g class="node">${body}</g>`;
}

/** Orthogonal polyline with rounded corners. */
export function pathD(pts: ElkPoint[], r = 6): string {
  if (pts.length < 2) return '';
  const [first, ...rest] = pts as [ElkPoint, ...ElkPoint[]];
  let d = `M${f(first.x)},${f(first.y)}`;
  for (let i = 0; i < rest.length; i++) {
    const p = rest[i] as ElkPoint;
    const prev = (i === 0 ? first : rest[i - 1]) as ElkPoint;
    const next = rest[i + 1];
    if (!next) {
      d += ` L${f(p.x)},${f(p.y)}`;
      break;
    }
    const d1 = Math.hypot(p.x - prev.x, p.y - prev.y);
    const d2 = Math.hypot(next.x - p.x, next.y - p.y);
    const k = Math.min(r, d1 / 2, d2 / 2);
    const a = {
      x: p.x - ((p.x - prev.x) / (d1 || 1)) * k,
      y: p.y - ((p.y - prev.y) / (d1 || 1)) * k,
    };
    const b = {
      x: p.x + ((next.x - p.x) / (d2 || 1)) * k,
      y: p.y + ((next.y - p.y) / (d2 || 1)) * k,
    };
    d += ` L${f(a.x)},${f(a.y)} Q${f(p.x)},${f(p.y)} ${f(b.x)},${f(b.y)}`;
  }
  return d;
}

const markerId = (colour: string) => `arr-${colour.replace('#', '')}`;

function edgeSvg(e: PlacedEdge): string {
  const { edge } = e;
  if (edge.hidden) return '';
  const dash = DASH[edge.line] ? ` stroke-dasharray="${DASH[edge.line]}"` : '';
  const title = edge.title ? `<title>${esc(edge.title)}</title>` : '';
  return `<path d="${pathD(e.points)}" fill="none" stroke="${edge.colour}" stroke-width="1.3"${dash} stroke-opacity="0.85" marker-end="url(#${markerId(edge.colour)})">${title}</path>`;
}

/** An edge label's text colour: ink on neutral edges, else the edge's own colour. */
export const labelColour = (edgeColour: string) => (edgeColour === NEUTRAL ? ink : edgeColour);

function edgeLabelSvg(e: PlacedEdge): string {
  const l = e.label;
  if (!l) return '';
  const cx = l.x + l.w / 2;
  const lines = l.lines
    .map(
      (t, i) =>
        `<text x="${f(cx)}" y="${f(l.y + 2 + LABEL_PX * LABEL_LINE * (i + 0.5))}" font-size="${LABEL_PX}" fill="${labelColour(e.edge.colour)}" text-anchor="middle" dominant-baseline="central" direction="rtl">${esc(t)}</text>`,
    )
    .join('');
  return `<g><rect x="${f(l.x)}" y="${f(l.y)}" width="${f(l.w)}" height="${f(l.h)}" rx="3" fill="${semantic.surfacePaper}" fill-opacity="0.9"/>${lines}</g>`;
}

function groupSvg(g: PlacedGroup): string {
  const cx = g.x + g.w / 2;
  // A family and a band of the Ṣarf view look alike: a box of things that belong together.
  const fills = g.group.kind === 'fills';
  const ar = g.group.ar;
  return [
    `<rect x="${f(g.x)}" y="${f(g.y)}" width="${f(g.w)}" height="${f(g.h)}" rx="10" fill="${fills ? gold[300] : gold[100]}" fill-opacity="${fills ? 0.22 : 0.45}" stroke="${fills ? gold[500] : gold[300]}" stroke-width="1.5"${fills ? ' stroke-dasharray="8 4"' : ''}/>`,
    ar
      ? `<text x="${f(cx)}" y="${f(g.y + 16)}" font-size="${GROUP_AR_PX}" font-weight="700" fill="${gold[900]}" text-anchor="middle" dominant-baseline="central" direction="rtl">${esc(ar)}</text>`
      : '',
    g.group.en
      ? `<text x="${f(cx)}" y="${f(g.y + (ar ? 34 : 24))}" font-family="${EN_FONT}" font-size="${EN_PX}" fill="${semantic.textMuted}" text-anchor="middle">${esc(g.group.en)}</text>`
      : '',
  ].join('');
}

/** A free-standing chip, for the legend and the per-construction footer. */
function chip(x: number, y: number, n: GNode): { svg: string; w: number; h: number } {
  const b = box({ ...n, en: undefined, sub: undefined });
  const s = nodeStyle(n);
  const svg = [
    `<g class="chip">${n.title ? `<title>${esc(n.title)}</title>` : ''}`,
    `<rect x="${f(x)}" y="${f(y)}" width="${b.w}" height="${b.h}" rx="${Math.min(s.rx, b.h / 2)}" fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.width}"${n.dashed ? ' stroke-dasharray="5 4"' : ''}/>`,
    `<text x="${f(x + b.w / 2)}" y="${f(y + b.h / 2)}" font-size="${AR_PX[n.kind]}" fill="${s.text}" text-anchor="middle" dominant-baseline="central" direction="rtl">${esc(n.ar)}</text></g>`,
  ].join('');
  return { svg, w: b.w, h: b.h };
}

// --- Header and legend -----------------------------------------------------------------------

interface Header {
  title: string;
  svg: string;
  h: number;
  w: number;
}

function enText(x: number, y: number, s: string, px: number, opts = ''): string {
  const fill = opts.includes('fill=') ? '' : ` fill="${ink}"`;
  return `<text x="${f(x)}" y="${f(y)}" font-family="${EN_FONT}" font-size="${px}"${fill} ${opts}>${esc(s)}</text>`;
}

/** Title lines, then optional legend rows, starting at the top left. */
function header(
  title: string,
  subtitle: string[],
  legend: LegendVariant | null,
  links: [string, string][],
): Header {
  const out: string[] = [];
  const x = 28;
  let y = 40;
  let w = 0;
  out.push(enText(x, y, title, 22, 'font-weight="700"'));
  w = Math.max(w, textWidth(title, 22));
  y += 10;
  for (const s of subtitle) {
    y += 20;
    out.push(enText(x, y, s, 13, `fill-opacity="0.8"`));
    w = Math.max(w, textWidth(s, 13));
  }
  if (links.length) {
    y += 22;
    let lx = x;
    for (const [label, href] of links) {
      out.push(
        `<a href="${esc(href)}" xlink:href="${esc(href)}">${enText(lx, y, label, 13, `fill="${caseColours.raf.text}" text-decoration="underline"`)}</a>`,
      );
      lx += textWidth(label, 13) + 24;
    }
  }
  if (legend) {
    y += 22;
    const l = legendSvg(x, y, legend);
    out.push(l.svg);
    y += l.h;
    w = Math.max(w, l.w);
  }
  return { title, svg: out.join('\n'), h: y + 16, w: w + x * 2 };
}

function legendSvg(
  x0: number,
  y0: number,
  variant: LegendVariant,
): { svg: string; w: number; h: number } {
  const ROW = 50;
  const out: string[] = [];
  let x = x0;
  let y = y0;
  let w = 0;
  const mid = () => y + ROW / 2;
  const row = (caption: string) => {
    w = Math.max(w, x - x0);
    if (x !== x0) y += ROW;
    x = x0;
    out.push(enText(x, mid() + 4, caption, 12, `font-weight="600" fill="${semantic.textMuted}"`));
    x += 104;
  };
  const sample = (n: GNode, label: string) => {
    const b = box({ ...n, en: undefined, sub: undefined });
    out.push(chip(x, mid() - b.h / 2, n).svg);
    x += b.w + 8;
    out.push(enText(x, mid() + 4, label, 12));
    x += textWidth(label, 12) + 22;
  };
  const line = (l: GraphLine, label: string) => {
    out.push(
      `<path d="M${f(x)},${f(mid())} h36" stroke="${ink}" stroke-width="1.5"${DASH[l] ? ` stroke-dasharray="${DASH[l]}"` : ''} marker-end="url(#${markerId(ink)})"/>`,
    );
    x += 46;
    out.push(enText(x, mid() + 4, label, 12));
    x += textWidth(label, 12) + 22;
  };
  for (const [caption, entries] of legendSamples(variant)) {
    row(caption);
    for (const e of entries) {
      if ('line' in e) line(e.line, e.label);
      else sample(e.node, e.label);
    }
  }
  w = Math.max(w, x - x0);
  return { svg: out.join('\n'), w, h: y + ROW - y0 };
}

export interface LegendEntry {
  label: string;
  node?: GNode;
  line?: GraphLine;
}

/** Which legend a view's header draws: the map's, the overview's or the Ṣarf view's. */
export type LegendVariant = 'grammar' | 'overview' | 'sarf';

/** The legend's rows (the SVG header draws them; the app's legend lists the same). */
export const legendRows: (variant: LegendVariant) => [string, LegendEntry[]][] = legendSamples;

type LegendSample = { label: string } & ({ line: GraphLine } | { node: GNode });

function legendSamples(variant: LegendVariant): [string, LegendSample[]][] {
  const node = (
    kind: GraphNodeKind,
    a: string,
    colour: GNode['colour'] = 'none',
    dashed = false,
  ): GNode => ({
    id: `legend-${kind}-${colour}`,
    key: `legend-${kind}-${colour}`,
    kind,
    ar: a,
    colour,
    title: '',
    dashed,
  });
  if (variant === 'sarf')
    return [
      [
        'Nodes',
        [
          { node: node('class', 'قسم'), label: 'word class (click for its links)' },
          { node: node('branch', 'نوع'), label: 'the kinds it divides into' },
          { node: node('bab', 'باب'), label: 'verb form: its model verb, letter or numeral' },
          { node: node('decl', 'صنف'), label: 'declension class' },
        ],
      ],
      [
        'Signs by state',
        [
          { node: node('sign', 'رفع', 'raf'), label: 'rafʿ' },
          { node: node('sign', 'نصب', 'nasb'), label: 'naṣb' },
          { node: node('sign', 'جر', 'jarr'), label: 'jarr' },
          { node: node('sign', 'جزم', 'jazm'), label: 'jazm' },
        ],
      ],
      [
        'Edges',
        [
          { line: 'solid', label: 'a kind of it · its sign in that state' },
          { line: 'dashed', label: 'attached to: takes that class’s signs' },
        ],
      ],
    ];
  return [
    [
      'Nodes',
      [
        { node: node('cx', 'تركيب'), label: 'construction' },
        { node: node('cat', 'فئة'), label: 'filler category' },
        { node: node('class', 'قسم'), label: 'word class' },
        {
          node: node('ref', 'تركيب', 'none', true),
          label: 'construction accepted by a role (links to it)',
        },
      ],
    ],
    [
      'Roles by case',
      [
        { node: node('role', 'رفع', 'raf'), label: 'rafʿ' },
        { node: node('role', 'نصب', 'nasb'), label: 'naṣb' },
        { node: node('role', 'جر', 'jarr'), label: 'jarr' },
        { node: node('role', 'جزم', 'jazm'), label: 'jazm' },
        { node: node('role', '—'), label: 'no case · follows its head · by construction' },
      ],
    ],
    [
      'Edges',
      variant === 'grammar'
        ? [
            { line: 'solid', label: 'has slot / accepts / subclass' },
            { line: 'dashed', label: 'only under a condition or in one school' },
            { line: 'dotted', label: 'category is filled by word class' },
          ]
        : [
            { line: 'solid', label: 'its slots take this (labels: the roles)' },
            { line: 'dashed', label: 'only under a condition or in one school' },
          ],
    ],
  ];
}

/** The roles any clause (or any construction) may take, as chips flowing right to left. */
function footer(
  cx: Construction,
  width: number,
): { svg: string; h: number; w: number } | undefined {
  const roles = alsoAllowedIn(cx);
  if (!roles.length) return undefined;
  const out: string[] = [];
  const x0 = 28;
  const w = Math.max(width, 680);
  const right = w - x0;
  let x = right;
  let y = 8;
  const where = cx.kind === 'clause' ? 'any clause or any construction' : 'any construction';
  out.push(
    enText(
      x0,
      y + 12,
      `Also allowed here (roles whose parents are ${where}):`,
      13,
      `font-weight="600" fill="${semantic.textMuted}"`,
    ),
  );
  y += 24;
  let rowH = 0;
  for (const r of roles) {
    const n = roleNodeOf(r);
    const b = box({ ...n, en: undefined, sub: undefined });
    if (x - b.w < x0) {
      x = right;
      y += rowH + 8;
      rowH = 0;
    }
    out.push(chip(x - b.w, y, n).svg);
    x -= b.w + 8;
    rowH = Math.max(rowH, b.h);
  }
  return { svg: out.join(''), h: y + rowH + 24, w };
}

function svgDoc(
  lay: Layout,
  head: Header,
  link: (n: GNode) => string | undefined,
  extra: { svg: string; h: number; w: number } | undefined,
  fontCss: string,
): string {
  const gy = head.h;
  const w = Math.ceil(Math.max(lay.w, head.w, extra?.w ?? 0));
  const h = Math.ceil(gy + lay.h + (extra ? extra.h : 0));
  const colours = new Set([ink, ...lay.edges.map((e) => e.edge.colour)]);
  const markers = [...colours]
    .map(
      (c) =>
        `<marker id="${markerId(c)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="${c}"/></marker>`,
    )
    .join('');
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${esc(AR_FONT)}" lang="ar">`,
    `<title>${esc(head.title)}</title>`,
    `<style>${fontCss}a .node:hover rect{stroke-width:3}a{cursor:pointer}</style>`,
    `<defs>${markers}</defs>`,
    `<rect width="100%" height="100%" fill="${semantic.surfacePaper}"/>`,
    head.svg,
    `<g transform="translate(0 ${gy})">`,
    ...lay.groups.map(groupSvg),
    ...lay.edges.map(edgeSvg),
    ...lay.nodes.map((p) => nodeSvg(p, link(p.node))),
    ...lay.edges.map(edgeLabelSvg),
    '</g>',
    extra ? `<g transform="translate(0 ${gy + lay.h})">${extra.svg}</g>` : '',
    '</svg>',
    '',
  ].join('\n');
}

export interface GraphSvgOptions {
  /** How links to other views are written (relative files, or the app's pages). */
  link: ViewLink;
  /** `@font-face` rules to embed (Amiri), so the file renders where the font is missing. */
  fontCss?: string;
}

/** A view's laid-out graph as a standalone SVG document, with its title, legend and footer. */
export function graphSvg(view: GraphView, lay: Layout, opts: GraphSvgOptions): string {
  const t = viewText(view);
  const head = header(
    t.title,
    t.subtitle,
    t.legend,
    t.links.flatMap(([label, to]): [string, string][] => {
      const href = opts.link(to, view);
      return href ? [[label, href]] : [];
    }),
  );
  const cx = view.kind === 'construction' ? constructionOf(view.id) : undefined;
  const extra = cx && footer(cx, lay.w);
  return svgDoc(
    lay,
    head,
    (n) => (n.to ? opts.link(n.to, view) : undefined),
    extra,
    opts.fontCss ?? '',
  );
}
