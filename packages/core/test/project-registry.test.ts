import { describe, expect, it, vi } from 'vitest';
import { newDoc } from '../src/model/create.ts';
import { makeView } from '../src/model/view.ts';
import { irab } from '../src/project/irab.ts';
import { narrative } from '../src/project/narrative.ts';
import { sarfHeading } from '../src/project/sarf.ts';
import { styleOf } from '../src/project/wording.ts';
import type { registry } from '../src/registry/index.ts';
import { absentCells, babLabel, declensionOf, sighaCells } from '../src/sarf/index.ts';
import { wordFactFields } from '../src/vocab/index.ts';
import { loadExample } from './examples.ts';

// Exercise the registry reader against a smaller edition, without changing the compiled file
// or the registry other suites read. Lookups and projections still use the real engine.
vi.mock('../src/registry/registry.json', async (importOriginal) => {
  const { default: compiled } = await importOriginal<{ default: typeof registry }>();
  const edition = structuredClone(compiled);
  edition.paradigms = edition.paradigms.filter((p) => p.id !== 'amr');
  for (const a of edition.attributes) {
    if (a.id === 'attr/sigha') delete a.cells;
    if (a.id === 'attr/transitivity') delete a.lexical;
  }
  for (const b of edition.abwab) if (b.id === 'bab/a_u') delete b.letter;
  edition.declensions.push({ id: 'decl/default', ar: 'عام', signs: { rafa: 'damma' } });
  for (const p of edition.projections) {
    if (p.id === 'proj/sarf_word') delete p.ar;
    if (p.id === 'proj/irab_word') {
      delete p.words?.extent;
      delete p.words?.clause;
      p.terms = {
        ...p.terms,
        'attr/voice:majhul': { ar: null },
        'class/harf': { ar: null },
        'class/old': { ar: null },
      };
    }
    if (p.id === 'proj/tarkib_narrative_en') {
      delete p.terms?.['role/mutaalliq']?.attach_en;
      delete p.terms?.['class/fiil_madi']?.en;
    }
  }
  return { default: edition };
});

describe('projections with optional wording absent', () => {
  it('distinguishes an unknown projection from a known one without templates', () => {
    expect(() => styleOf('proj/unknown')).toThrow('unknown projection proj/unknown');
    const style = styleOf('proj/tarkib_narrative_ur');
    expect(style.has('leaf')).toBe(false);
    expect(style.t('leaf')).toBe('');
    expect(sarfHeading()).toBe('');
  });

  it('leaves suppressed labels and missing glosses out of the text', () => {
    const doc = loadExample('ex01');
    const verb = doc.nodes['ex01:n1'];
    if (verb?.kind !== 'leaf') throw new Error('missing verb');
    verb.attrs = { ...verb.attrs, 'attr/voice': 'majhul' };
    expect(irab(doc)[0]?.text).toBe('قَرَأَ: فعل ماض مبني على الفتح.');
    delete verb.attrs['attr/voice'];
    expect(narrative(doc)[0]?.text).toBe('قَرَأَ = فعل ماض.');
  });

  it('leaves suppressed classes unsaid, even when a former class is no longer defined', () => {
    const doc = newDoc('قد زيد');
    const [particle, noun] = Object.values(doc.nodes).filter((n) => n.kind === 'leaf');
    if (!particle || !noun) throw new Error('missing words');
    particle.wordClass = 'class/harf';
    noun.wordClass = 'class/old';
    expect(irab(doc).map((l) => l.body)).toEqual(['.', '.']);
  });

  it('quotes the whole clause without an extent limit and uses the ordinary connection gloss', () => {
    const doc = loadExample('ex04');
    expect(irab(doc).at(-1)?.text).toContain('«يَرْفَعُ إِبْرَاهِيمُ وَإِسْمَاعِيلُ الْقَوَاعِدَ مِنَ الْبَيْتِ»');
    expect(narrative(doc).some((l) => l.text.includes('(Connecting Phrase) with'))).toBe(true);
  });
});

describe('optional ṣarf tables', () => {
  it('uses no restrictions or prefilled choices without a command table or cells', () => {
    expect(absentCells('class/fiil_amr')).toEqual([]);
    expect(sighaCells()).toEqual([]);
    expect(babLabel('bab/a_u', 'course')).toBe('نَصَرَ يَنْصُرُ');
  });

  it('uses an unconditional final declension when no specific row matched', () => {
    const view = makeView(loadExample('ex01'));
    expect(declensionOf(view, 'ex01:n2')?.decl.id).toBe('decl/default');
  });

  it('removes fields from the bank when they are no longer lexical', () => {
    expect(wordFactFields('fil').map((a) => a.id)).toEqual(['attr/conjugability', 'attr/lexgroup']);
  });
});
