import { describe, expect, it } from 'vitest';
import type { AnalysisDoc } from '../src/model/doc.ts';
import { sarf, sarfHeading } from '../src/project/sarf.ts';
import { exampleNames, loadExample } from './examples.ts';

/** An example with some leaves' class and attributes changed (undefined removes one). */
function edited(
  name: string,
  edits: Record<string, { cls?: string; attrs?: Record<string, string | undefined> }>,
): AnalysisDoc {
  const doc = loadExample(name);
  for (const [id, e] of Object.entries(edits)) {
    const n = doc.nodes[`${name}:${id}`];
    if (n?.kind !== 'leaf') throw new Error(`${name}:${id} is not a leaf`);
    if (e.cls) n.wordClass = e.cls;
    const next: Record<string, string | string[]> = { ...n.attrs };
    for (const [k, v] of Object.entries(e.attrs ?? {})) {
      if (v === undefined) delete next[k];
      else next[k] = v;
    }
    n.attrs = next;
  }
  return doc;
}

const text = (doc: AnalysisDoc) => sarf(doc).map((l) => l.text);

describe('the «الصرف» section (proj/sarf_word, docs/HANDOFF-sarf.md §6)', () => {
  it('has no line for a word that records none of its facts: the examples record none', () => {
    for (const name of exampleNames) expect(sarf(loadExample(name)), name).toEqual([]);
    expect(sarfHeading()).toBe('الصرف');
  });

  it('says al-Jadwal’s shape: kind and source, bāb, wazn (on Q 1:4)', () => {
    const doc = edited('ex01', {
      n3: {
        cls: 'class/ism_fail',
        attrs: { 'attr/lemma': 'ملك يملك', 'attr/verb_form': 'bab/a_i', 'attr/wazn': 'فاعل' },
      },
    });
    expect(text(doc)).toEqual(['كِتَابَ: اسم فاعل من ملك يملك، باب ضرب، وزنه فاعل.']);
    const [line] = sarf(doc);
    expect(line).toMatchObject({ nodeId: 'ex01:n3', label: 'كِتَابَ', position: 'nasb' });
  });

  it('names an enhanced form by its pattern, a simple one as «باب …»', () => {
    expect(
      text(
        edited('ex01', {
          n2: {
            cls: 'class/ism_fail',
            attrs: { 'attr/lemma': 'أنعم', 'attr/verb_form': 'bab/form_4' },
          },
        }),
      ),
    ).toEqual(['الطَّالِبُ: اسم فاعل من أنعم، فعله على وزن أَفْعَلَ.']);
    // The pattern is the past's: a present verb says whose (al-Jadwal 2:3).
    expect(
      text(
        edited('ex08', {
          n21: { attrs: { 'attr/verb_form': 'bab/form_4' } },
        }),
      ),
    ).toEqual(['يَنْبُتْ: فعل مضارع، ماضيه على وزن أَفْعَلَ.']);
    expect(text(edited('ex01', { n1: { attrs: { 'attr/verb_form': 'bab/a_u' } } }))).toEqual([
      'قَرَأَ: فعل ماض، باب نصر.',
    ]);
  });

  it('says a sound change and the form before it: «فيه إعلال … أصله …» (al-Jadwal 1:5)', () => {
    expect(
      text(
        edited('ex08', {
          n21: { attrs: { 'attr/ilal': 'إعلال بالتسكين', 'attr/asl': 'ينبت' } },
        }),
      ),
    ).toEqual(['يَنْبُتْ: فعل مضارع، فيه إعلال بالتسكين، أصله ينبت.']);
  });

  it('a plain noun is not given a kind: a plural by its singular, else what it comes from', () => {
    expect(
      text(
        edited('ex01', {
          n3: { attrs: { 'attr/number': 'jam_taksir', 'attr/lemma': 'كتب' } },
          n4: { attrs: { 'attr/lemma': 'نحا', 'attr/wazn': 'فعل' } },
        }),
      ),
    ).toEqual(['كِتَابَ: جمع كتب.', 'النَّحْوِ: من نحا، وزنه فعل.']);
    // A collective is a singular word: its lemma is no singular of it (قوم, Tasheel p. 71).
    expect(
      text(edited('ex01', { n2: { attrs: { 'attr/number': 'ism_jam', 'attr/lemma': 'قوم' } } })),
    ).toEqual(['الطَّالِبُ: من قوم.']);
  });

  it('lines follow reading order; a kind, a number or an unknown bāb alone says nothing', () => {
    const doc = edited('ex01', {
      n4: { attrs: { 'attr/wazn': 'فعل' } },
      n1: { attrs: { 'attr/verb_form': 'bab/form_2' } },
      n2: { cls: 'class/ism_fail', attrs: { 'attr/number': 'jam_taksir' } },
      n3: { attrs: { 'attr/verb_form': 'not a bab', 'attr/lemma': '  ' } },
    });
    expect(text(doc)).toEqual(['قَرَأَ: فعل ماض، على وزن فَعَّلَ.', 'النَّحْوِ: وزنه فعل.']);
  });
});
