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
    dashed = false,
  ) =>
    out.push(
      `<rect x="${b.x + 0.75}" y="${b.y + 0.75}" width="${b.width - 1.5}" height="${b.height - 1.5}" rx="12" fill="${fill}" stroke="${edge}" stroke-width="1.5"${dashed ? ' stroke-dasharray="4 4"' : ''}/>`,
    );

  out.push(`<rect width="${S.width}" height="${S.height}" fill="${c('var(--surface-paper)')}"/>`);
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
      `<path d="${esc(a.d)}" fill="none" stroke="${c('var(--link-neutral)')}" stroke-width="2.5" stroke-dasharray="2 4"/>`,
    );

  // Group labels, their roles and holes.
  for (const b of S.brackets) {
    const cs = caseStyle(caseOfPosition(b.position));
    chip(b.label, c('var(--fill-subtle)'), c('var(--border-default)'), b.untyped);
    text(
      b.label.x + b.label.width / 2,
      b.label.y + b.label.height / 2,
      b.label.text,
      16,
      c('var(--case-none-text)'),
      700,
    );
    if (b.role) {
      chip(b.role, c(cs.fill), c(cs.edge));
      text(
        b.role.x + b.role.width / 2,
        b.role.y + b.role.height / 2,
        b.role.text,
        16,
        c(cs.text),
        700,
      );
    }
    for (const h of b.holes) {
      chip(h, c('var(--surface-paper)'), c('var(--border-default)'), true);
      text(h.x + h.width / 2, h.y + h.height / 2, h.text, 16, c('var(--text-muted)'), 700);
    }
  }
  for (const a of S.arcs) {
    chip(a.label, c('var(--surface-paper)'), c('var(--surface-paper)'));
    text(
      a.label.x + a.label.width / 2,
      a.label.y + a.label.height / 2,
      a.label.text,
      16,
      c('var(--text-muted)'),
      700,
    );
  }

  // Tiles with their class, role and case bar.
  for (const p of S.tiles) {
    const cs = caseStyle(caseOfPosition(p.position));
    const y = S.top;
    const mid = p.x + p.width / 2;
    const edge = p.roleLabel ? c(cs.edge) : c('var(--border-default)');
    const dashed = p.kind === 'implicit' || !p.done;
    out.push(
      `<rect x="${p.x + 1}" y="${y + G.tileY + 1}" width="${p.width - 2}" height="${G.tileHeight - 2}" rx="16" fill="${c('var(--surface-paper)')}" stroke="${edge}" stroke-width="2"${dashed ? ' stroke-dasharray="6 6"' : ''}/>`,
    );
    text(mid, y + G.tileY + G.tileHeight / 2, p.text, 40, c(cs.text));
    if (p.classLabel)
      text(mid, y + G.typeY + G.typeHeight / 2, p.classLabel, 16, c('var(--text-muted)'));
    if (p.roleLabel || p.rolePlaceholder) {
      const label = p.roleLabel || 'الدور؟';
      const box = { x: p.x + 4, y: y + G.roleY, width: p.width - 8, height: G.roleHeight };
      chip(
        box,
        p.roleLabel ? c(cs.fill) : c('var(--surface-paper)'),
        p.roleLabel ? c(cs.edge) : c('var(--border-default)'),
        !p.roleLabel,
      );
      text(
        mid,
        box.y + box.height / 2,
        label,
        20,
        p.roleLabel ? c(cs.text) : c('var(--text-muted)'),
        700,
      );
    }
    if (p.classLabel || p.roleLabel)
      out.push(
        `<rect x="${p.x + G.barInset}" y="${y + G.barY}" width="${p.width - 2 * G.barInset}" height="${G.barHeight}" rx="4" fill="${p.roleLabel ? c(cs.stroke) : c('var(--border-subtle)')}"/>`,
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
): Promise<string> {
  const measure = await loadMeasure();
  if (!measure) throw new Error('Text measurement is unavailable');
  // The export keeps the standard sizes and its 960 px minimum, whatever the screen.
  const S = layoutScene(doc, measure, view, { ...opts, minWidth: G.exportMinWidth });
  const fontCss = await embeddedAmiriCss();
  return sceneToSvg(S, cssResolver(getComputedStyle(document.documentElement)), fontCss);
}
