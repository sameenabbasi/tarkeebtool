import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  caseColours,
  contrast,
  dark,
  gold,
  graphite,
  highlight,
  ink,
  semantic,
} from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { GROUP_COLOURS } from '../render/constructionColours.ts';

// Vitest stubs CSS imports, so read the file itself (tests run from apps/web).
const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');
const [lightCss, darkCss] = css.split(':root[data-theme="dark"] {') as [string, string];
const find = (block: string, name: string) =>
  new RegExp(`--${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim().toUpperCase();

const themes = [
  {
    theme: 'light',
    value: (name: string) => find(lightCss, name),
    colours: { caseColours, gold, graphite, highlight, ink, semantic },
  },
  {
    theme: 'dark',
    // What the dark block leaves out keeps its light declaration, as in the cascade.
    value: (name: string) => find(darkCss, name) ?? find(lightCss, name),
    colours: dark,
  },
];

describe.each(themes)('tokens.css mirrors core/colour/tokens.ts ($theme)', ({ value, colours }) => {
  const resolved = (name: string): string | undefined => {
    const token = value(name);
    const reference = /^VAR\(--([A-Z0-9-]+)\)$/.exec(token ?? '')?.[1];
    return reference ? resolved(reference.toLowerCase()) : token;
  };

  it('gold ramp and ink', () => {
    for (const [step, hex] of Object.entries(colours.gold)) expect(value(`gold-${step}`)).toBe(hex);
    expect(value('ink')).toBe(colours.ink);
    expect(value('highlight')).toBe(colours.highlight);
  });

  it('graphite and every semantic colour', () => {
    for (const [step, hex] of Object.entries(colours.graphite))
      expect(value(`graphite-${step}`)).toBe(hex);
    for (const [name, hex] of Object.entries(colours.semantic))
      expect(resolved(name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)), name).toBe(hex);
  });

  it('case colours', () => {
    for (const [c, v] of Object.entries(colours.caseColours)) {
      expect(value(`case-${c}-text`)).toBe(v.text);
      expect(value(`case-${c}-fill`)).toBe(v.fill);
      expect(value(`case-${c}-edge`)).toBe(v.edge);
    }
  });
});

it.each([
  ['light', lightCss, gold[50]],
  ['dark', darkCss, dark.gold[50]],
] as const)(
  'every construction colour stands out on %s paper, 3:1 for lines',
  (_, block, paper) => {
    const colours = [...block.matchAll(/--group-\d+:\s*(#[0-9a-f]{6})/g)].map(
      (m) => m[1] as string,
    );
    expect(colours).toHaveLength(GROUP_COLOURS);
    for (const c of colours) expect(contrast(c, paper), c).toBeGreaterThanOrEqual(3);
  },
);

it('the dark theme sets every colour the light one writes out', () => {
  const literal = /--([\w-]+):[^;]*(?:#[0-9a-f]{6}|rgba\()/g;
  const names = (block: string) => [...block.matchAll(literal)].map((m) => m[1]);
  expect(names(lightCss).filter((n) => !names(darkCss).includes(n))).toEqual([]);
});
