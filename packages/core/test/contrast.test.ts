import { describe, expect, it } from 'vitest';
import {
  type Case,
  caseColours,
  caseOfPosition,
  caseVar,
  contrast,
  dark,
  gold,
  highlight,
  ink,
  semantic,
} from '../src/colour/index.ts';

const TEXT = 7;
const NON_TEXT = 3;
const cases = Object.keys(caseColours) as Case[];

describe('contrast()', () => {
  it('matches WCAG reference values', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrast('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });
  it('rejects malformed colours', () => {
    expect(() => contrast('red', '#fff')).toThrow();
  });
});

const themes = [
  { theme: 'light', caseColours, highlight, ink, semantic },
  { theme: 'dark', ...dark },
];

describe.each(themes)('token contrast, $theme (HANDOFF §7)', (t) => {
  const { caseColours, highlight, ink, semantic } = t;
  const paper = semantic.surfacePaper;
  const textPairs: [string, string, string][] = [
    ['ink on paper', ink, paper],
    ['ink on subtle fill', ink, semantic.fillSubtle],
    ['ink on toolbar', ink, semantic.surfaceToolbar],
    ['ink on workspace', ink, semantic.surfaceWorkspace],
    ['muted text on paper', semantic.textMuted, paper],
    ['muted text on subtle fill', semantic.textMuted, semantic.fillSubtle],
    ['paper text on ink', paper, ink],
    ['primary button', semantic.primaryText, semantic.primaryFill],
    ['graphite on a type tag', semantic.structureText, semantic.structureFill],
    ['graphite on paper (construction and relation labels)', semantic.structureText, paper],
    ['graphite on a highlighted label', semantic.structureText, highlight],
    ['failure message on its own fill', semantic.failureText, semantic.failureFill],
    ...cases.flatMap((c): [string, string, string][] => [
      [`${c} text on paper`, caseColours[c].text, paper],
      [`${c} text on ${c} fill`, caseColours[c].text, caseColours[c].fill],
      [`${c} text on a highlight`, caseColours[c].text, highlight],
    ]),
    ['ink on a highlight', ink, highlight],
    // Contents panel: a sentence square's number on its hover tint.
    ['ink on a hovered square', ink, semantic.borderSubtle],
  ];

  const nonTextPairs: [string, string, string][] = [
    ['default border on paper', semantic.borderDefault, paper],
    ['primary button on paper', semantic.primaryFill, paper],
    ['progress on its track', semantic.progressFill, semantic.borderSubtle],
    ['neutral link on paper', semantic.linkNeutral, paper],
    ['focus ring on paper', semantic.selectedRing, paper],
    ['focus ring on toolbar', semantic.selectedRing, semantic.surfaceToolbar],
    ['editor edge on paper', semantic.structureEdge, paper],
    ['editor edge on warm control hover', semantic.structureEdge, semantic.fillSubtle],
    ['editor edge on graphite control fill', semantic.structureEdge, semantic.structureFill],
    ['editor edge on highlighted structure', semantic.structureEdge, highlight],
    ['focus ring on graphite control fill', semantic.selectedRing, semantic.structureFill],
    ['failure border on its own fill', semantic.failureText, semantic.failureFill],
    ...cases.map((c): [string, string, string] => [
      `${c} edge on paper`,
      caseColours[c].edge,
      paper,
    ]),
    ...cases.map((c): [string, string, string] => [
      `${c} edge on ${c} fill`,
      caseColours[c].edge,
      caseColours[c].fill,
    ]),
  ];

  it.each(textPairs)('%s ≥ 7:1', (_, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(TEXT);
  });

  it.each(nonTextPairs)('%s ≥ 3:1', (_, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(NON_TEXT);
  });
});

describe('case colour names', () => {
  it('names CSS tokens for recorded and unknown positions', () => {
    expect(caseVar(caseOfPosition('rafa'), 'text')).toBe('--case-raf-text');
    expect(caseVar(caseOfPosition('jarr'), 'fill')).toBe('--case-jarr-fill');
    expect(caseVar(caseOfPosition(undefined), 'edge')).toBe('--case-none-edge');
  });

  it('keeps nasb (red) and jazm (teal) apart in hue', () => {
    expect(caseColours.nasb.text).not.toBe(caseColours.jazm.text);
    expect(dark.caseColours.nasb.text).not.toBe(dark.caseColours.jazm.text);
    expect(gold[50]).toBe(semantic.surfacePaper);
  });
});
