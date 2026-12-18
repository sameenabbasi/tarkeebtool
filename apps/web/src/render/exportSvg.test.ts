import { type AnalysisDoc, type Bracket, G, makeView, scene, type Tile } from '@tarkeeb/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { examples } from '../app/examples.ts';
import { exportDiagramSvg, sceneToSvg } from './exportSvg.ts';
import { exportText } from './exportText.ts';
import * as fonts from './fonts.ts';
import * as measurements from './measure.ts';

const doc = examples.ex01 as AnalysisDoc;
const view = makeView(doc);
const measure = {
  sentence: (t: string) => t.length * 20,
  typeChip: (t: string) => t.length * 8,
  roleChip: (t: string) => t.length * 10,
  label: (t: string) => t.length * 8,
};

describe('diagram export', () => {
  const S = scene(doc, measure, view, { relations: 'all' });
  const svg = sceneToSvg(S, (ref) => (ref.startsWith('var(') ? '#123456' : ref));

  it('is a well-formed standalone SVG of the scene size', () => {
    const root = parseSvg(svg);
    expect(root.getAttribute('width')).toBe(String(S.width));
    expect(root.getAttribute('height')).toBe(String(S.height));
  });

  it('holds every tile, label and role, with no CSS variables left', () => {
    for (const t of S.tiles) expect(svg).toContain(`>${t.text}<`);
    for (const b of S.brackets) {
      expect(svg).toContain(`>${b.label.text}<`);
      if (b.role) expect(svg).toContain(`>${b.role.text}<`);
    }
    expect(svg).not.toContain('var(--');
  });
});

describe('text export', () => {
  it("has the sentence, the i'rab lines and the narrative", () => {
    const text = exportText(doc, view);
    expect(text.startsWith(doc.source.text)).toBe(true);
    expect(text).toContain('الإعراب');
    expect(text).toContain('Tarkib');
  });
});

function parseSvg(svg: string) {
  const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml');
  expect(parsed.querySelector('parsererror')).toBeNull();
  return parsed.documentElement;
}

describe('scene details in the exported drawing', () => {
  it('keeps split-word tints, dashed bracket gaps, relation paths and their labels', () => {
    const split = examples.ex03 as AnalysisDoc;
    const S = scene(split, measure, makeView(split), { relations: 'all' });
    const root = parseSvg(sceneToSvg(S, () => '#123456'));
    expect(root.querySelectorAll('rect[rx="20"]')).toHaveLength(S.tints.length);
    expect(root.querySelector('line[stroke-dasharray="4 6"]')).not.toBeNull();
    const paths = [...root.querySelectorAll('path')];
    expect(paths.map((p) => p.getAttribute('d'))).toEqual(S.arcs.map((a) => a.d));
    for (const a of S.arcs) expect(root.textContent).toContain(a.label.text);
  });

  it('escapes text and draws holes and legacy role prompts as dashed chips, not completed roles', () => {
    const S = scene(doc, measure, view);
    const bracket = S.brackets[0] as Bracket;
    const part = S.tiles[0] as Tile;
    const unlabelled = S.tiles[1] as Tile;
    const hole = { ...bracket.label, edgeId: 'slot', text: 'فاعل؟' };
    const root = parseSvg(
      sceneToSvg(
        {
          ...S,
          brackets: [{ ...bracket, role: null, holes: [hole] }],
          tiles: [
            { ...part, roleLabel: '', rolePlaceholder: true },
            { ...unlabelled, text: '<أ & ب> "ج"', classLabel: '', roleLabel: '', done: false },
          ],
        },
        (ref) => (ref === 'var(--border-subtle)' ? '#112233' : '#ffeecc'),
      ),
    );
    expect(root.textContent).toContain('<أ & ب> "ج"');
    expect(root.textContent).toContain(hole.text);
    expect(root.textContent).toContain('الدور؟');
    expect(root.querySelectorAll('rect[stroke-dasharray="4 4"]')).toHaveLength(2);
    expect(root.querySelectorAll('rect[stroke-dasharray="6 6"]')).toHaveLength(1);
    expect(root.querySelectorAll('rect[fill="#112233"]')).toHaveLength(1);
  });
});

describe('browser diagram export', () => {
  afterEach(() => vi.restoreAllMocks());

  it('resolves nested colour tokens and packages the font at the export width, not the editor width', async () => {
    vi.spyOn(measurements, 'loadMeasure').mockResolvedValue({ ...measure, sentence: () => 64 });
    vi.spyOn(fonts, 'embeddedAmiriCss').mockResolvedValue('@font-face{font-family:Amiri}');
    const style = document.createElement('div').style;
    style.setProperty('--surface-paper', 'var(--gold-50)');
    style.setProperty('--gold-50', '#fff9eb');
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(style);
    const root = parseSvg(await exportDiagramSvg(doc, view, { minWidth: 2000 }));
    expect(root.getAttribute('width')).toBe(String(G.exportMinWidth));
    expect(root.querySelector('rect')?.getAttribute('fill')).toBe('#fff9eb');
    expect(root.querySelector('style')?.textContent).toBe('@font-face{font-family:Amiri}');
  });

  it('reports missing text measurement before loading the fonts for embedding', async () => {
    vi.spyOn(measurements, 'loadMeasure').mockResolvedValue(null);
    const embed = vi.spyOn(fonts, 'embeddedAmiriCss').mockResolvedValue('');
    await expect(exportDiagramSvg(doc, view, {})).rejects.toThrow(
      'Text measurement is unavailable',
    );
    expect(embed).not.toHaveBeenCalled();
  });
});
