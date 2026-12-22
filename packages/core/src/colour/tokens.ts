/**
 * Design tokens (Gold & Parchment), mirrored from apps/web/src/styles/tokens.css.
 * Used by exports (SVG) and tests. Keep the two files in sync; a test checks they match.
 */
import type { Position } from '../model/doc.ts';

/** Colour keys of the case palette (the token names in tokens.css). */
export type Case = 'raf' | 'nasb' | 'jarr' | 'jazm' | 'none';

/** The palette entry for a position (المحل); unknown or no position is `none`. */
export const caseOfPosition = (p: Position | undefined): Case =>
  p === 'rafa' ? 'raf' : p === undefined ? 'none' : p;

export const gold = {
  50: '#FFF9EB',
  100: '#FCEFCB',
  200: '#F8E19A',
  300: '#F1CF68',
  400: '#E8BE45',
  500: '#D4A72C',
  600: '#B08519',
  700: '#8A6512',
  800: '#634810',
  900: '#3D2C0B',
} as const;

export const graphite = {
  100: '#EEF0EF',
  500: '#73787B',
  800: '#344046',
} as const;

export const ink = '#2A1A0B';

/** The learner's highlight on a tile or group label (diagram notes): a pale marker green, so it
 * never reads as a case colour; every case text keeps ≥ 7:1 on it. */
export const highlight = '#E8F3C4';

export const semantic = {
  surfaceWorkspace: gold[400],
  surfaceToolbar: gold[500],
  surfacePaper: gold[50],
  primaryFill: ink,
  primaryText: gold[50],
  progressFill: ink,
  fillSubtle: gold[100],
  borderSubtle: gold[200],
  borderDefault: gold[600],
  textInk: ink,
  textMuted: gold[800],
  linkNeutral: gold[800],
  structureFill: graphite[100],
  structureEdge: graphite[500],
  structureText: graphite[800],
  failureText: '#733400',
  failureFill: '#FFEBDB',
  selectedRing: ink,
} as const;

export interface CaseColours {
  text: string;
  fill: string;
  edge: string;
}

export const caseColours: Record<Case, CaseColours> = {
  raf: { text: '#1A3592', fill: '#DDE4FA', edge: '#5C78D6' },
  nasb: { text: '#861B12', fill: '#FADCD5', edge: '#C2584B' },
  jarr: { text: '#5C2170', fill: '#EEDDF4', edge: '#9A5BB0' },
  jazm: { text: '#084651', fill: '#D3ECEF', edge: '#3E8A96' },
  none: { text: '#3D2C0B', fill: '#FCEFCB', edge: '#AC8218' },
};

/** The dark theme (`:root[data-theme="dark"]` in tokens.css): the same names and jobs, charcoal.
 * Exports never use it; the contrast and sync tests do. */
const darkGold = {
  50: '#222427',
  100: '#2C2F33',
  200: '#3D4045',
  300: '#5A5F66',
  400: '#6F757D',
  500: '#7C838B',
  600: '#8B9199',
  700: '#A3A9B0',
  800: '#C3C7CC',
  900: '#E2E3E1',
} as const;
const darkGraphite = { 100: '#303439', 500: '#9AA0A7', 800: '#D3D7DB' } as const;
const darkInk = '#F1F1EF';

export const dark = {
  gold: darkGold,
  graphite: darkGraphite,
  ink: darkInk,
  highlight: '#2B3517',
  semantic: {
    surfaceWorkspace: '#121314',
    surfaceToolbar: '#1A1B1D',
    surfacePaper: darkGold[50],
    primaryFill: '#CFB67C',
    primaryText: '#1F1A0F',
    progressFill: '#CFB67C',
    fillSubtle: darkGold[100],
    borderSubtle: darkGold[200],
    borderDefault: darkGold[600],
    textInk: darkInk,
    textMuted: darkGold[800],
    linkNeutral: darkGold[800],
    structureFill: darkGraphite[100],
    structureEdge: darkGraphite[500],
    structureText: darkGraphite[800],
    failureText: '#FFBF94',
    failureFill: '#46291A',
    selectedRing: darkInk,
  },
  caseColours: {
    raf: { text: '#B3C8FF', fill: '#2A3350', edge: '#7F9BEB' },
    nasb: { text: '#FFB5AB', fill: '#4A2A28', edge: '#E07A6E' },
    jarr: { text: '#DDBBF5', fill: '#3E2D4B', edge: '#B583D6' },
    jazm: { text: '#8EDCDB', fill: '#1F3D40', edge: '#4FA9AE' },
    none: { text: '#E6E2D8', fill: '#35342F', edge: '#9C968A' },
  } satisfies Record<Case, CaseColours>,
} as const;

/** CSS custom-property names, for code that emits var() references. */
export const caseVar = (c: Case, part: keyof CaseColours) => `--case-${c}-${part}`;
