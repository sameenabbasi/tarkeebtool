import {
  type AnalysisDoc,
  caseOfPosition,
  G,
  scene as layoutScene,
  type Scene,
  type SceneOptions,
  type View,
} from '@tarkeeb/core';
import { caseStyle } from './caseStyle.ts';
import { embeddedAmiriCss } from './fonts.ts';
import { loadMeasure } from './measure.ts';

/** Resolves a colour reference (`var(--token)` or a literal) to a value an SVG file can hold. */
export type Resolve = (ref: string) => string;

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const AR = "Amiri, 'Noto Naskh Arabic', serif";

/**
 * The diagram as a standalone SVG (export): drawn from the core scene, like the editor, with
 * every colour resolved, so it opens anywhere. Interactive bits (selection, holes' focus, popovers)
 * are left out; holes are kept as dashed chips because they show what is still missing.
 */
export function sceneToSvg(S: Scene, resolve: Resolve, fontCss = ''): string {
  const c = (ref: string) => esc(resolve(ref));
  const paper = c('var(--surface-paper)');
  const geo = S.geo;
  const wordSize = geo.name === 'compact' ? 32 : 40;
  const roleSize = geo.name === 'compact' ? 18 : 20;
  const structure = {
    text: c('var(--structure-text)'),
    fill: c('var(--structure-fill)'),
    edge: c('var(--structure-edge)'),
  };
  const out: string[] = [];
  const text = (
    x: number,
    y: number,
    s: string,
    size: number,
    fill: string,
    weight: 400 | 700 = 400,
  ) =>
    out.push(
      `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="middle" dominant-baseline="central" direction="rtl">${esc(s)}</text>`,
    );
  const chip = (
    b: { x: number; y: number; width: number; height: number },
    fill: string,
    edge: string,
    {
      dashed = false,
      kind = 'role',
    }: { dashed?: boolean; kind?: 'role' | 'type' | 'construction' | 'relation' } = {},
  ) => {
    const radius = kind === 'role' ? 12 : 4;
    const weight = kind === 'role' ? 1.5 : 1;
    const inset = weight / 2;
    const dash = dashed ? ' stroke-dasharray="4 4"' : '';
    out.push(
      `<rect x="${b.x + inset}" y="${b.y + inset}" width="${b.width - weight}" height="${b.height - weight}" rx="${radius}" fill="${fill}" stroke="${edge}" stroke-width="${weight}"${dash}/>`,
    );
    if (kind === 'construction') {
      const top = b.y + radius;
      const end = b.height - 2 * radius;
      out.push(
        `<path d="M ${b.x + 1} ${top} v ${end} M ${b.x + b.width - 1} ${top} v ${end}" fill="none" stroke="${edge}" stroke-width="2"${dash}/>`,
      );
    }
  };

  out.push(`<rect width="${S.width}" height="${S.height}" fill="${paper}"/>`);
  for (const g of S.tints)
    out.push(
      `<rect x="${g.x}" y="${g.y}" width="${g.width}" height="${g.height}" rx="20" fill="${c('var(--fill-subtle)')}"/>`,
    );

  // Brackets and arcs (the editor's SVG layer).
  for (const b of S.brackets) {
    const stroke = c(caseStyle(caseOfPosition(b.position)).stroke);
    out.push(`<g stroke="${stroke}" stroke-width="2.5" stroke-linecap="round">`);
    for (const p of b.pieces)
      out.push(
        `<line x1="${p.x1}" x2="${p.x2}" y1="${b.y}" y2="${b.y}"${p.dashed ? ' stroke-dasharray="4 6"' : ''}/>`,
      );
    for (const d of b.drops)
      out.push(`<line x1="${d.x}" x2="${d.x}" y1="${d.y1 + 4}" y2="${d.y2}"/>`);
    out.push('</g>');
  }
  for (const a of S.arcs)
    out.push(
      `<path d="${esc(a.d)}" fill="none" stroke="${structure.text}" stroke-width="2.5" stroke-dasharray="2 4"/>`,
    );

  // Group labels, their roles and holes.
  for (const b of S.brackets) {
    const cs = caseStyle(caseOfPosition(b.position));
    chip(b.label, paper, structure.edge, { dashed: b.untyped, kind: 'construction' });
    text(
      b.label.x + b.label.width / 2,
      b.label.y + b.label.height / 2,
      b.label.text,
      16,
      structure.text,
      700,
    );
    if (b.role) {
      chip(b.role, c(cs.fill), c(cs.edge));
      text(
        b.role.x + b.role.width / 2,
        b.role.y + b.role.height / 2,
        b.role.text,
        roleSize,
        c(cs.text),
        700,
      );
    }
    for (const h of b.holes) {
      chip(h, paper, structure.edge, { dashed: true });
      text(h.x + h.width / 2, h.y + h.height / 2, h.text, 16, c('var(--text-muted)'), 700);
    }
  }
  for (const a of S.arcs) {
    chip(a.label, paper, structure.edge, { kind: 'relation' });
    text(
      a.label.x + a.label.width / 2,
      a.label.y + a.label.height / 2,
      a.label.text,
      16,
      structure.text,
      700,
    );
  }

  // Tiles with their class, role and case bar.
  for (const p of S.tiles) {
    const caseName = caseOfPosition(p.position);
    const cs = caseStyle(caseName);
    const showCaseEdge = caseName !== 'none' || !!p.roleLabel;
    const y = S.top;
    const mid = p.x + p.width / 2;
    const edge = showCaseEdge ? c(cs.edge) : structure.edge;
    const dashed = p.kind === 'implicit' || !p.done;
    out.push(
      `<rect x="${p.x + 1}" y="${y + geo.tileY + 1}" width="${p.width - 2}" height="${geo.tileHeight - 2}" rx="16" fill="${paper}" stroke="${edge}" stroke-width="2"${dashed ? ' stroke-dasharray="6 6"' : ''}/>`,
    );
    text(mid, y + geo.tileY + geo.tileHeight / 2, p.text, wordSize, c(cs.text));
    if (p.classLabel) {
      const folded = p.kind === 'group';
      const tag = {
        x: mid - p.classWidth / 2,
        y: y + geo.typeY,
        width: p.classWidth,
        height: geo.typeHeight,
      };
      chip(tag, folded ? paper : structure.fill, structure.edge, {
        kind: folded ? 'construction' : 'type',
      });
      text(mid, tag.y + tag.height / 2, p.classLabel, 16, structure.text);
    }
    if (p.roleLabel || p.rolePlaceholder) {
      const label = p.roleLabel || 'الدور؟';
      const box = { x: p.x + 4, y: y + geo.roleY, width: p.width - 8, height: geo.roleHeight };
      chip(box, p.roleLabel ? c(cs.fill) : paper, p.roleLabel ? c(cs.edge) : structure.edge, {
        dashed: !p.roleLabel,
      });
      text(
        mid,
        box.y + box.height / 2,
        label,
        roleSize,
        p.roleLabel ? c(cs.text) : c('var(--text-muted)'),
        700,
      );
    }
    if (p.classLabel || p.roleLabel)
      out.push(
        `<rect x="${p.x + geo.barInset}" y="${y + geo.barY}" width="${p.width - 2 * geo.barInset}" height="${geo.barHeight}" rx="4" fill="${showCaseEdge ? c(cs.stroke) : structure.edge}"/>`,
      );
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${S.width}" height="${S.height}" viewBox="0 0 ${S.width} ${S.height}" font-family="${esc(AR)}" lang="ar">`,
    fontCss ? `<style>${fontCss}</style>` : '',
    ...out,
    '</svg>',
  ].join('\n');
}

/** Resolves `var(--x)` (nested) against the page's computed tokens. */
export function cssResolver(root: CSSStyleDeclaration): Resolve {
  const resolve = (ref: string): string =>
    ref.replace(/var\((--[\w-]+)\)/g, (_, name: string) =>
      resolve(root.getPropertyValue(name).trim()),
    );
  return resolve;
}

/** Builds the export in the browser: measures like the editor, embeds Amiri so it travels. */
export async function exportDiagramSvg(
  doc: AnalysisDoc,
  view: View,
  opts: SceneOptions,
  theme: 'light' | 'dark' = 'light',
): Promise<string> {
  const measure = await loadMeasure();
  if (!measure) throw new Error('Text measurement is unavailable');
  // The export keeps the standard sizes and its 960 px minimum, whatever the screen.
  const S = layoutScene(doc, measure, view, { ...opts, geometry: G, minWidth: G.exportMinWidth });
  const fontCss = await embeddedAmiriCss();
  // The file's own theme, whatever the one on screen: an element wears it while colours resolve.
  const themed = document.createElement('div');
  themed.dataset.theme = theme;
  themed.hidden = true;
  document.body.append(themed);
  try {
    return sceneToSvg(S, cssResolver(getComputedStyle(themed)), fontCss);
  } finally {
    themed.remove();
  }
}
