/**
 * Thirty sentences of *Solving Tarkeeb*, chapter one, built with the editor's own builders from
 * the tarkīb the book gives (test/solving-tarkeeb/sentences.ts). For each: integrity holds after
 * every op, the analysis is complete (every part classified and labelled, every group typed, no
 * empty slot), the advisories are exactly those listed with their reasons, the narrative says the
 * book's cited lines, the gaps are still gaps, and the iʿrāb and the diagram project it.
 */
import { describe, expect, it } from 'vitest';
import { advisories } from '../src/advise/advisories.ts';
import { scene } from '../src/diagram/scene.ts';
import { docStatus, progress } from '../src/model/status.ts';
import { irab } from '../src/project/irab.ts';
import { narrative } from '../src/project/narrative.ts';
import { arabicWords, says } from './cite.ts';
import { type Built, build } from './solving-tarkeeb/build.ts';
import { sentences } from './solving-tarkeeb/sentences.ts';

const measure = { sentence: () => 40, typeChip: () => 20, roleChip: () => 20, label: () => 20 };

describe('Solving Tarkeeb, chapter one: thirty sentences built as a learner builds them', () => {
  it('has thirty sentences, each once', () => {
    expect(sentences).toHaveLength(30);
    expect(new Set(sentences.map((s) => s.id)).size).toBe(30);
    expect(new Set(sentences.map((s) => s.text.replaceAll('|', ''))).size).toBe(30);
  });

  for (const s of sentences) {
    describe(`${s.id} (p. ${s.pages}) ${s.text.replaceAll('|', '')}`, () => {
      let memo: Built | undefined;
      const built = () => {
        memo ??= build(s.text, s.tree, s.relations);
        return memo;
      };
      const lines = () => narrative(built().doc).map((l) => arabicWords(l.text));

      it('builds with the editor’s ops, integrity holding after each', () => {
        expect(built().ops).toBeGreaterThan(0);
      });

      it('is complete: every part classified and labelled, every group typed', () => {
        const { doc } = built();
        const p = progress(doc);
        expect(p.labelled).toBe(p.parts);
        expect(p).toMatchObject({ untypedGroups: 0, openEdges: 0 });
        expect(docStatus(doc)).toBe('complete');
      });

      it('shows only the advisories listed', () => {
        const open = advisories(built().doc)
          .filter((a) => !a.overridden)
          .map((a) => `${a.rule}: ${a.message}`);
        const listed = (s.advisories ?? []).map((a) => a.rule);
        expect(open.map((a) => a.split(':')[0]).sort(), open.join('\n')).toEqual(listed.sort());
      });

      for (const cite of s.cites)
        it(`says: ${cite.slice(0, 70)}…`, () => {
          expect(
            lines().some((line) => says(line, arabicWords(cite))),
            `no narrative line says: ${cite}`,
          ).toBe(true);
        });

      it('its gaps are still gaps', () => {
        // A gap the narrative now says should move up into `cites`.
        for (const gap of s.gaps ?? [])
          expect(
            lines().some((line) => says(line, arabicWords(gap.cite))),
            `now said, move it out of gaps: ${gap.cite}`,
          ).toBe(false);
      });

      it('projects an iʿrāb line and a diagram tile for every written part', () => {
        const { doc } = built();
        const leaves = Object.values(doc.nodes).filter((n) => n.kind === 'leaf');
        const said = new Set(irab(doc).flatMap((l) => (l.kind === 'word' ? [l.nodeId] : [])));
        expect(leaves.filter((n) => !said.has(n.id))).toEqual([]);
        const tiles = scene(doc, measure).tiles.filter((t) => t.kind === 'leaf');
        expect(tiles).toHaveLength(leaves.length);
      });
    });
  }
});

/**
 * What building these sentences showed outside the cited lines. Each test pins today's output;
 * when one starts failing because the gap was closed, turn it round (or delete it) and update
 * test/solving-tarkeeb/GAPS.md.
 */
describe('Solving Tarkeeb, chapter one: gaps pinned until fixed', () => {
  const docOf = (id: string, withLinks = true) => {
    const s = sentences.find((x) => x.id === id);
    if (!s) throw new Error(id);
    return build(s.text, s.tree, withLinks ? s.relations : []).doc;
  };
  const irabOf = (id: string, label: string) =>
    irab(docOf(id)).find((l) => l.kind === 'word' && l.label === label)?.text;

  it('the book never draws a رابط: without one, a verbal خبر shows the رابط advisory', () => {
    // This is why `relations` draws the link a learner adds (here هُوَ → اَلْجَاهِلُ).
    const rules = advisories(docOf('al-jahilu-yarda', false)).map((a) => a.rule);
    expect(rules).toEqual(['role/khabar#requires[0]']);
  });

  it('gap: an implicit pronoun the book does not name is printed as “∅” in the narrative', () => {
    for (const id of ['an-nasu-bil-libas', 'ad-dunya-bil-wasail'])
      expect(narrative(docOf(id)).map((l) => l.text)).toContain(
        'The ضمير (Pronoun) inside it, which is “∅”, is the فاعل (Doer).',
      );
  });

  it('gap: the iʿrāb calls a written subject suffix (a `contained` pronoun) مستتر', () => {
    // The واو of جَهِلُوْا and the تاء of شِئْتَ are ضمير متصل في محل رفع فاعل.
    expect(irabOf('an-nasu-adaun', 'جَهِلُوْا')).toBe('جَهِلُوْا: فعل ماض، وفاعله مستتر فيه.');
    expect(irabOf('idha-fataka-al-haya', 'شِئْتَ')).toBe('شِئْتَ: فعل ماض، وفاعله مستتر فيه.');
  });

  it('gap: the iʿrāb leaves a coupled متعلق without what it attaches to', () => {
    const lines = irab(docOf('ad-dunya-bil-wasail')).map((l) => l.text);
    expect(lines).toContain('والجار والمجرور «بِالْوَسَائِلِ» متعلِّق.');
  });

  it('gap: the iʿrāb names a relative noun in a جار ومجرور twice', () => {
    expect(irabOf('an-nasu-adaun', 'مَا')).toBe('مَا: اسم موصول، اسم مجرور باللام، وهو اسم موصول.');
  });
});
