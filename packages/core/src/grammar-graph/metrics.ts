/**
 * Text metrics and node boxes for the grammar graph. Estimated, then padded: the script has no
 * canvas, and the app sizes its nodes the same way so the screen and the SVG share one layout.
 */
import type { GGroup, GNode, GraphNodeKind } from './model.ts';

export const AR_FONT = "Amiri, 'Noto Naskh Arabic', serif";
export const EN_FONT = 'Inter, system-ui, sans-serif';
const MARK = /\p{Mn}/u;
const ARABIC = /\p{Script=Arabic}/u;

export function textWidth(s: string, px: number): number {
  let em = 0;
  for (const ch of s) {
    if (MARK.test(ch)) continue;
    if (ch === ' ') em += 0.28;
    else if (ARABIC.test(ch)) em += 0.5;
    else if (/[A-Z]/.test(ch)) em += 0.68;
    else if (/[mwMW]/.test(ch)) em += 0.82;
    else if (/[iljtf.,:;'’ʿ()|·!]/.test(ch)) em += 0.3;
    else if (/[0-9]/.test(ch)) em += 0.58;
    else em += 0.55;
  }
  return em * px;
}

/** Greedy word wrap to a pixel width, at most `maxLines` (the last one ellipsed). */
export function wrap(s: string, px: number, width: number, maxLines = 3): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of s.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && textWidth(next, px) > width) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = `${lines[maxLines - 1]}…`;
  }
  return lines;
}

export const PAD_X = 12;
export const PAD_Y = 8;
export const AR_PX: Record<GraphNodeKind, number> = {
  cx: 19,
  role: 17,
  cat: 17,
  class: 15,
  any: 16,
  ref: 15,
  family: 17,
  bab: 17,
  branch: 17,
  decl: 17,
  sign: 15,
};
export const EN_PX = 11;
export const SUB_PX = 10;
/** Line heights (× font size) of a node's Arabic, English and sub lines. */
export const AR_LINE = 1.5;
export const EN_LINE = 1.35;
export const SUB_LINE = 1.6;
const EN_WRAP: Record<GraphNodeKind, number> = {
  cx: 210,
  role: 200,
  cat: 170,
  class: 140,
  any: 140,
  ref: 140,
  family: 170,
  bab: 150,
  branch: 150,
  decl: 170,
  sign: 110,
};

/**
 * The least height of a node (a one-line role chip's): every node is a target, and the app opens a
 * view at no less than 0.6 of this size, where it still meets WCAG 2.2's 24 px.
 */
export const MIN_H = 42;

export interface Box {
  w: number;
  h: number;
  /** The English, wrapped. */
  en: string[];
}

export function box(n: Pick<GNode, 'kind' | 'ar' | 'en' | 'sub'>): Box {
  const arPx = AR_PX[n.kind];
  const en = n.en ? wrap(n.en, EN_PX, EN_WRAP[n.kind], n.kind === 'cx' ? 3 : 2) : [];
  const widths = [
    textWidth(n.ar, arPx),
    ...en.map((l) => textWidth(l, EN_PX)),
    // The sub line is bold: allow for the heavier weight.
    n.sub ? textWidth(n.sub, SUB_PX) * 1.12 : 0,
  ];
  const h =
    PAD_Y * 2 + arPx * AR_LINE + en.length * EN_PX * EN_LINE + (n.sub ? SUB_PX * SUB_LINE : 0);
  return { w: Math.ceil(Math.max(...widths) + PAD_X * 2), h: Math.max(MIN_H, Math.ceil(h)), en };
}

/** Edge labels (the overview's role names): size and line height. */
export const LABEL_PX = 13;
export const LABEL_LINE = 1.45;
/** Room for a group's title above its members. */
export const GROUP_TITLE = 44;
export const GROUP_AR_PX = 17;

export const groupTitleWidth = (gr: GGroup) =>
  Math.max(gr.ar ? textWidth(gr.ar, GROUP_AR_PX) : 0, gr.en ? textWidth(gr.en, EN_PX) : 0);

/** Wraps a '، '-joined list of Arabic names to a pixel width, keeping names whole. */
export function wrapArabicList(s: string, width: number): string[] {
  const items = s.split('، ');
  const lines: string[] = [];
  let cur = '';
  for (const it of items) {
    const next = cur ? `${cur}، ${it}` : it;
    if (cur && textWidth(next, LABEL_PX) > width) {
      lines.push(cur);
      cur = it;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}
