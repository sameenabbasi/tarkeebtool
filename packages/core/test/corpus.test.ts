import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readingOrder } from '../src/model/derive.ts';
import { makeView } from '../src/model/view.ts';
import { irab } from '../src/project/irab.ts';
import { NARRATIVE_PROJECTION, narrative } from '../src/project/narrative.ts';
import { projectionOf } from '../src/registry/index.ts';
import { loadExample } from './examples.ts';

interface Item {
  id: string;
  source: { work: string; locator: string };
  example: string;
  reading?: number;
  same_sentence: boolean;
  /** Attributes to record on a word of the example before projecting (by reading order or text). */
  patch?: { word?: number; word_text?: string; attrs: Record<string, string> }[];
  narrative?: string[];
  irab?: string[];
  gaps: { cite: string; why: string }[];
}

/**
 * The Arabic words of a line, in order: quoted words («…», “…”, "…") and everything that is not
 * Arabic are set aside; diacritics and tatweel are stripped and hamza and yaa forms folded.
 */
function arabicWords(line: string): string[] {
  return line
    .normalize('NFC')
    .replace(/«[^»]*»|“[^”]*”|"[^"]*"/g, ' ')
    .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .split(/[^ء-ي]+/)
    .filter(Boolean);
}

/** Do the cited words all appear, in order, in the line? */
const says = (line: string[], cite: string[]) => {
  let i = 0;
  for (const w of line) if (w === cite[i]) i++;
  return cite.length > 0 && i === cite.length;
};

const dirs = ['corpus', 'corpus-private'].map((d) => join(import.meta.dirname, d));
const items: Item[] = dirs.flatMap((dir) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith('.json') && f !== 'glosses.json')
        .sort()
        .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Item)
    : [],
);

describe('cited lines from the books (test/corpus)', () => {
  for (const item of items) {
    const doc = loadExample(item.example);
    for (const p of item.patch ?? []) {
      const leaves = readingOrder(makeView(doc)).filter((n) => n.kind === 'leaf');
      const leaf =
        p.word !== undefined
          ? leaves[p.word]
          : leaves.find((n) => {
              const seg = doc.segments[n.segmentId];
              return seg && doc.source.text.slice(seg.span.start, seg.span.end) === p.word_text;
            });
      if (!leaf) throw new Error(`${item.id}: no word to patch`);
      const node = doc.nodes[leaf.id];
      if (node?.kind === 'leaf') node.attrs = { ...node.attrs, ...p.attrs };
    }
    const reading =
      item.reading === undefined ? undefined : Object.values(doc.readings ?? {})[item.reading];
    const spec = reading ? { readingId: reading.id } : {};
    const texts = {
      narrative: narrative(doc, spec).map((l) => arabicWords(l.text)),
      irab: irab(doc, spec).map((l) => arabicWords(l.text)),
    };
    for (const kind of ['narrative', 'irab'] as const)
      for (const cite of item[kind] ?? [])
        it(`${item.id} (${item.source.locator}): ${cite.slice(0, 60)}…`, () => {
          expect(
            texts[kind].some((line) => says(line, arabicWords(cite))),
            `no ${kind} line of ${item.example} says: ${cite}`,
          ).toBe(true);
        });
    it(`${item.id}: its gaps are still gaps`, () => {
      // A gap the generator now says should be moved up into the cited lines.
      for (const gap of item.gaps)
        expect(
          [...texts.narrative, ...texts.irab].some((line) => says(line, arabicWords(gap.cite))),
          `now said, move it out of gaps: ${gap.cite}`,
        ).toBe(false);
    });
  }

  it('counts what is covered', () => {
    const cited = items.reduce((n, i) => n + (i.narrative?.length ?? 0) + (i.irab?.length ?? 0), 0);
    const gaps = items.reduce((n, i) => n + i.gaps.length, 0);
    expect(cited).toBeGreaterThanOrEqual(33);
    expect(gaps).toBeLessThanOrEqual(17);
  });

  it('uses the glosses the table records', () => {
    const { glosses } = JSON.parse(
      readFileSync(join(import.meta.dirname, 'corpus/glosses.json'), 'utf8'),
    ) as { glosses: { term: string; used: string }[] };
    const terms = projectionOf(NARRATIVE_PROJECTION)?.terms ?? {};
    for (const g of glosses) expect(terms[g.term]?.en, g.term).toBe(g.used);
  });
});
