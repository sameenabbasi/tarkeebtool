import { type ElkEngine, type ElkNodeJson, layoutGraph, viewGraph } from '@tarkeeb/core';
import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import { expect, it, vi } from 'vitest';
import * as fonts from '../render/fonts.ts';
import * as files from '../ui/download.ts';
import { downloadGraphSvg, graphSvgFile, svgFileName } from './downloadGraphSvg.ts';

const elk = new ELK();
const engine: ElkEngine = {
  layout: (g) => elk.layout(g as ElkNode) as unknown as Promise<ElkNodeJson>,
};

it('the download is the full view as a standalone SVG, linking back to the page', async () => {
  const view = { kind: 'map' } as const;
  const g = viewGraph(view);
  const svg = graphSvgFile(
    view,
    await layoutGraph(g, engine),
    'https://tarkeeb.test',
    '@font-face{}',
  );
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  expect(doc.querySelector('parsererror')).toBeNull();
  expect(doc.documentElement.getAttribute('width')).toMatch(/^\d+$/);
  // Every node drawn (the map on screen may be folded; the file never is).
  const titles = new Set([...doc.querySelectorAll('g.node > title')].map((t) => t.textContent));
  for (const n of g.nodes) expect(titles).toContain(n.title);
  expect(svg).toContain('href="https://tarkeeb.test/grammar/cx/jumla_ismiyya"');
  expect(svg).toContain('@font-face{}');
  expect(svg).not.toContain('var(--');
}, 20_000);

it('names the file as npm run graph does', () => {
  expect(svgFileName({ kind: 'map' })).toBe('grammar.svg');
  expect(svgFileName({ kind: 'overview' })).toBe('overview.svg');
  expect(svgFileName({ kind: 'sarf' })).toBe('sarf.svg');
  expect(svgFileName({ kind: 'construction', id: 'cx/idafa' })).toBe('idafa.svg');
  expect(svgFileName({ kind: 'focus', id: 'role/majrur' })).toBe('role-majrur.svg');
});

it('a focus view downloads whole, its placeholder drawn and its hidden edge not', async () => {
  const view = { kind: 'focus', id: 'cx/nass' } as const;
  const svg = graphSvgFile(view, await layoutGraph(viewGraph(view), engine), 'https://t.test');
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  expect(doc.querySelector('parsererror')).toBeNull();
  expect(svg).toContain('Used in no construction');
  // One drawn edge per visible link: the placeholder's layout-only edge is left out.
  const drawn = viewGraph(view).edges.filter((e) => !e.hidden).length;
  expect(doc.querySelectorAll('path[marker-end]')).toHaveLength(drawn);
});

it('the Ṣarf view downloads whole; its word classes link to their links on the page', async () => {
  const view = { kind: 'sarf' } as const;
  const svg = graphSvgFile(view, await layoutGraph(viewGraph(view), engine), 'https://t.test');
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  expect(doc.querySelector('parsererror')).toBeNull();
  expect(svg).toContain('href="https://t.test/grammar/focus/class/ism"');
  expect(svg).toContain('attached to: takes that class’s signs');
});

it('saves the named SVG with embedded fonts and links on the current origin', async () => {
  vi.spyOn(fonts, 'embeddedAmiriCss').mockResolvedValue('@font-face{font-family:Amiri}');
  const save = vi.spyOn(files, 'download').mockImplementation(() => {});
  try {
    await downloadGraphSvg({ kind: 'sarf' });
    expect(save).toHaveBeenCalledWith(
      'sarf.svg',
      expect.stringContaining('@font-face{font-family:Amiri}'),
      'image/svg+xml',
    );
    expect(save.mock.calls[0]?.[1]).toContain(
      `href="${window.location.origin}/grammar/focus/class/ism"`,
    );
  } finally {
    vi.restoreAllMocks();
  }
});
