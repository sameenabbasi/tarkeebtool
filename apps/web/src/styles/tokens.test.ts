import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { caseColours, contrast, gold, graphite, highlight, ink, semantic } from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { GROUP_COLOURS } from '../render/constructionColours.ts';

// Vitest stubs CSS imports, so read the file itself (tests run from apps/web).
const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');
const value = (name: string) =>
  new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1]?.trim().toUpperCase();

const resolved = (name: string): string | undefined => {
  const token = value(name);
  const reference = /^VAR\(--([A-Z0-9-]+)\)$/.exec(token ?? '')?.[1];
  return reference ? resolved(reference.toLowerCase()) : token;
};

describe('tokens.css mirrors core/colour/tokens.ts', () => {
  it('gold ramp and ink', () => {
    for (const [step, hex] of Object.entries(gold)) expect(value(`gold-${step}`)).toBe(hex);
    expect(value('ink')).toBe(ink);
    expect(value('highlight')).toBe(highlight);
  });

  it('editor structure and failure colours', () => {
    for (const [step, hex] of Object.entries(graphite)) expect(value(`graphite-${step}`)).toBe(hex);
    expect(resolved('structure-fill')).toBe(semantic.structureFill);
    expect(resolved('structure-edge')).toBe(semantic.structureEdge);
    expect(resolved('structure-text')).toBe(semantic.structureText);
    expect(resolved('failure-text')).toBe(semantic.failureText);
    expect(resolved('failure-fill')).toBe(semantic.failureFill);
  });

  it('case colours', () => {
    for (const [c, v] of Object.entries(caseColours)) {
      expect(value(`case-${c}-text`)).toBe(v.text);
      expect(value(`case-${c}-fill`)).toBe(v.fill);
      expect(value(`case-${c}-edge`)).toBe(v.edge);
    }
  });
});

it('every construction colour (Colour by construction) stands out on paper, 3:1 for lines', () => {
  const paper = value('gold-50') as string;
  const colours = [...css.matchAll(/--group-\d+:\s*(#[0-9a-f]{6})/g)].map((m) => m[1] as string);
  expect(colours).toHaveLength(GROUP_COLOURS);
  for (const c of colours) expect(contrast(c, paper), c).toBeGreaterThanOrEqual(3);
});
