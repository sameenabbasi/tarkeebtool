import type { Geometry, Measure } from '@tarkeeb/core';
import { transliterate } from './translit.ts';

/** The Latin line's font (the caption scale, a little smaller on a phone). */
export const LATIN_FONT = {
  standard: '500 11px Inter, system-ui, sans-serif',
  compact: '500 10px Inter, system-ui, sans-serif',
} as const;
/** The room the Latin line takes under a chip's Arabic. */
const LINE = { standard: 14, compact: 12 } as const;

/**
 * The geometry with room for a Latin line inside the class chips, role chips and group labels:
 * each chip grows by one line and everything under it moves down by as much. The layout engine
 * (core scene) is unchanged; it only reads the taller numbers.
 */
export function withTranslit(geo: Geometry): Geometry {
  const l = LINE[geo.name];
  const rl = geo.rowLabels;
  return {
    ...geo,
    typeHeight: geo.typeHeight + l,
    roleY: geo.roleY + l,
    roleHeight: geo.roleHeight + l,
    barY: geo.barY + 2 * l,
    bracketTop: geo.bracketTop + 2 * l,
    labelHeight: geo.labelHeight + l,
    rowStep: geo.rowStep + 2 * l,
    rowLabels: rl ? { ...rl, type: rl.type + l / 2, role: rl.role + l + l / 2 } : null,
  };
}

let ctx: CanvasRenderingContext2D | null | undefined;
const cache = new Map<string, number>();
function latinWidth(text: string, size: Geometry['name']): number {
  const key = `${size}|${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (ctx === undefined) ctx = document.createElement('canvas').getContext('2d');
  // Without a canvas (tests), about 6.5 px a letter at 11 px.
  let w = text.length * (size === 'compact' ? 6 : 6.5);
  if (ctx) {
    ctx.font = LATIN_FONT[size];
    w = ctx.measureText(text).width;
  }
  cache.set(key, w);
  return w;
}

/** The measurer, widened where a chip's Latin line is wider than its Arabic. */
export function withTranslitMeasure(m: Measure, size: Geometry['name']): Measure {
  const wider = (f: (t: string) => number) => (text: string) => {
    const lat = transliterate(text);
    return lat ? Math.max(f(text), latinWidth(lat, size)) : f(text);
  };
  return {
    sentence: m.sentence,
    typeChip: wider(m.typeChip),
    roleChip: wider(m.roleChip),
    label: wider(m.label),
  };
}
