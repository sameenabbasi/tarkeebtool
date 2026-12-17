import { describe, expect, it } from 'vitest';
import { narrative, narrativeText } from '../src/project/narrative.ts';
import { exampleNames, loadExample } from './examples.ts';

/**
 * Golden narratives for every example, in the default view and under each named reading
 * (fixtures/narrative/*.txt). The projection is the reference (docs/decisions.md); after an
 * intended wording change, regenerate with `npm run test -w @tarkeeb/core -- -u` and review the
 * diff line by line. Wording is checked against the books in corpus.test.ts, not here.
 */
describe('tarkīb narrative, golden text', () => {
  for (const name of exampleNames) {
    const doc = loadExample(name);
    it(`${name}, default view`, async () => {
      await expect(`${narrativeText(doc)}\n`).toMatchFileSnapshot(
        `./fixtures/narrative/${name}.txt`,
      );
    });
    Object.values(doc.readings ?? {}).forEach((rd, i) => {
      it(`${name}, reading “${rd.label}”`, async () => {
        await expect(`${narrativeText(doc, { readingId: rd.id })}\n`).toMatchFileSnapshot(
          `./fixtures/narrative/${name}.r${i}.txt`,
        );
      });
    });
  }
});

describe('tarkīb narrative, rules', () => {
  const lines = (name: string, spec = {}) => narrative(loadExample(name), spec).map((l) => l.text);
  const withAlternative = (name: string, label: string) => {
    const doc = loadExample(name);
    const choice = Object.values(doc.nodes).find((n) => n.kind === 'choice');
    if (choice?.kind !== 'choice') throw new Error(`${name} has no choice`);
    const alt = choice.alternatives.find((a) => a.label?.includes(label));
    return narrative(doc, { select: { [choice.id]: alt?.id as string } }).map((l) => l.text);
  };

  it('every term has its gloss; a verb is named by its tense', () => {
    expect(lines('ex01').slice(0, 4)).toEqual([
      'قَرَأَ = فعل ماض (Past-tense verb).',
      'الطَّالِبُ = فاعل (Doer).',
      'كِتَابَ = مضاف (Possessed).',
      'النَّحْوِ = مضاف إليه (Possessor).',
    ]);
    // The role is said even where the class name begins with it (صفة مشبهة).
    expect(lines('ex03')).toContain('عَظِيمٌ = صفة (Adjective).');
  });

  it('a verb with its voice and word form recorded says them, as the book does', () => {
    expect(lines('ex08')[0]).toBe(
      'قَالَ = فعل ماض (Past-tense verb) in the word form of واحد مذكر غائب (Singular, Masculine, Third-Person).',
    );
    const doc = loadExample('ex01');
    const verb = Object.values(doc.nodes).find(
      (n) => n.kind === 'leaf' && n.wordClass === 'class/fiil_madi',
    );
    if (verb?.kind !== 'leaf') throw new Error('no verb');
    verb.attrs = {
      ...verb.attrs,
      'attr/voice': 'majhul',
      'attr/number': 'jam_mudhakkar_salim',
      'attr/person': 'mutakallim',
      'attr/gender': 'mudhakkar',
    };
    // The first person has no gender in its word form; any plural is «جمع».
    expect(narrative(doc)[0]?.text).toBe(
      'قَرَأَ = فعل ماض مجهول (Passive, past-tense verb) in the word form of جمع متكلم (Plural, First-Person).',
    );
  });

  it('an enhanced verb form is named as the book names it; a simple one is not (ST p. 35)', () => {
    const withForm = (name: string, id: string, form: string) => {
      const doc = loadExample(name);
      const verb = doc.nodes[`${name}:${id}`];
      if (verb?.kind !== 'leaf') throw new Error('no verb');
      verb.attrs = { ...verb.attrs, 'attr/verb_form': form };
      return narrative(doc).find((l) => l.nodeId === verb.id)?.text;
    };
    expect(withForm('ex08', 'n1', 'bab/form_4')).toBe(
      'قَالَ = فعل ماض (Past-tense verb) on باب الإفعال, in the word form of واحد مذكر غائب (Singular, Masculine, Third-Person).',
    );
    // Without a word form the bāb ends the description.
    expect(withForm('ex01', 'n1', 'bab/form_10')).toBe(
      'قَرَأَ = فعل ماض (Past-tense verb) on باب الاستفعال.',
    );
    expect(withForm('ex08', 'n1', 'bab/a_u')).toBe(lines('ex08')[0]);
    expect(withForm('ex08', 'n1', 'not a bab')).toBe(lines('ex08')[0]);
  });

  it('an attached pronoun has two labels: what it is and its role', () => {
    expect(lines('ex08')).toContain(
      'هِ = ضمير متصل (Attached Pronoun) and the مضاف إليه (Possessor).',
    );
  });

  it('a hidden pronoun is inside the word before it, or inside the word that is named', () => {
    expect(lines('ex02')).toContain(
      'The ضمير (Pronoun) inside it, which is “هو”, is the فاعل (Doer).',
    );
    // ex07: the pronoun heads ذو الحال + حال; its verb is one group out, and was just described.
    expect(lines('ex07')).toContain(
      'The ضمير (Pronoun) inside it, which is “أَنَا”, is the ذو الحال (Owner of the State).',
    );
    // ex05, «متعلق بمحذوف تقديره كائن»: the participle has no line of its own, so it is named.
    const kain = withAlternative('ex05', 'كائن');
    expect(kain.some((l) => l.startsWith('The ضمير (Pronoun) inside “كائن”'))).toBe(true);
  });

  it('a جار ومجرور is «Connected with» its target: drawn, or the verb beside it', () => {
    expect(lines('ex04')).toContain(
      'The جر (Preposition) along with its مجرور (Genitive) join up to become متعلِّق (Connected) with “يَرْفَعُ”.',
    );
    // ex08 draws no تعلق: the متعلِّق belongs to the verb of its clause.
    expect(lines('ex08')).toContain(
      'The جر (Preposition) along with its مجرور (Genitive) join up to become متعلِّق (Connected) with “قَالَ”.',
    );
    // An omitted target says so, and is then named by its word in the next join.
    const basran = Object.values(loadExample('ex06').readings ?? {})[2];
    const text = lines('ex06', { readingId: basran?.id });
    expect(text).toContain(
      'The جر (Preposition) along with its مجرور (Genitive) join up to become متعلِّق (Connected) with “كَائِنٌ”, which is محذوف (Omitted).',
    );
    expect(text).toContain(
      '“كَائِنٌ” along with its متعلِّق (Connecting Phrase) join up to become the خبر (Predicate) of the مبتدأ (Subject, which is “ابْتِدَائِي”).',
    );
  });

  it('a group is the part «of» the word it belongs to', () => {
    expect(lines('ex06')).toContain(
      'The مضاف (Possessed) along with its مضاف إليه (Possessor) join up to become the مجرور (Genitive) of the جر (Preposition, which is “بِ”).',
    );
    // A follower is not said to be "of" the long group it follows.
    expect(lines('ex07').join('\n')).not.toContain('of the معطوف عليه');
  });

  it('a clause names itself, then in turn becomes its role', () => {
    expect(lines('ex02')).toContain(
      'The فعل (Verb) along with its فاعل (Doer) join up to become a جملة فعلية خبرية (Verbal Clause), which in turn becomes the خبر (Predicate) of the مبتدأ (Subject, which is “زَيْدٌ”).',
    );
    expect(
      lines('ex03').some((l) =>
        l.includes('become a جملة شرطية جزائية (Conditional Clause), which in turn becomes'),
      ),
    ).toBe(true);
  });

  it('a sentence is خبرية or إنشائية with its place in the text, or has its own name', () => {
    expect(lines('ex04').at(-1)).toMatch(
      /become a جملة فعلية إنشائية ابتدائية \(Verbal Clause\)\.$/,
    );
    expect(lines('ex07').at(-1)).toMatch(/become a جملة معطوفة \(Conjunctive Sentence\)\.$/);
  });

  it('qualifiers follow the role and join its gloss', () => {
    const kufan = Object.values(loadExample('ex02').readings ?? {})[1];
    expect(lines('ex02', { readingId: kufan?.id })[0]).toBe('زَيْدٌ = فاعل مقدم (Advanced Doer).');
    expect(lines('ex06')).toContain('الرَّحْمَنِ = صفة أولى (First Adjective).');
  });

  it('an omitted part says that it is omitted', () => {
    expect(lines('ex03')).toContain('The جزاء (Result) is محذوف (Omitted).');
    expect(lines('ex06')[0]).toBe('“أَشْرَعُ” is the فعل (Verb), and is مقدر (Hidden).');
  });

  it('ends with the other ways of analysing a part', () => {
    expect(lines('ex02').at(-1)).toBe(
      'There is another way to do the tarkeeb of «زَيْدٌ قَامَ (هو)»: فاعل مقدم.',
    );
    expect(lines('ex01').some((l) => l.startsWith('There is another way'))).toBe(false);
    const notes = narrative(loadExample('ex05')).filter((l) => l.kind === 'note');
    expect(notes).toHaveLength(1);
    expect(notes[0]?.text).toContain('; or ');
  });

  it('never prints a menu label', () => {
    for (const name of exampleNames) {
      const doc = loadExample(name);
      const all = [{}, ...Object.values(doc.readings ?? {}).map((r) => ({ readingId: r.id }))];
      for (const spec of all)
        for (const l of narrative(doc, spec)) {
          if (l.kind === 'note') continue; // a note quotes the alternatives' own labels
          expect(l.text, `${name}: ${l.text}`).not.toMatch(/ \/ |\(اسم مشتق|\(لام|\(مشبه/);
        }
    }
    expect(lines('ex03')).toContain('لَ = حرف توكيد (Particle of Emphasis).');
  });

  it('prints no blank while the analysis is half made', () => {
    const blank = /= \.| {2}| \.$|its and|the \(|a \.$|\(\)|“”|«»| ,/;
    for (const name of ['ex01', 'ex05', 'ex06']) {
      const doc = loadExample(name);
      for (const n of Object.values(doc.nodes)) {
        if (n.kind !== 'composition') continue;
        for (const edge of n.children) {
          const d = structuredClone(doc);
          const twin = d.nodes[n.id];
          if (twin?.kind !== 'composition') continue;
          for (const e of twin.children) if (e.id === edge.id) e.role = null;
          for (const l of narrative(d)) expect(l.text, l.text).not.toMatch(blank);
          const noClass = structuredClone(d);
          for (const m of Object.values(noClass.nodes)) if (m.kind === 'leaf') delete m.wordClass;
          for (const l of narrative(noClass)) expect(l.text, l.text).not.toMatch(blank);
          const noConstruction = structuredClone(d);
          for (const m of Object.values(noConstruction.nodes))
            if (m.kind === 'composition' && m.construction !== 'cx/nass') m.construction = null;
          for (const l of narrative(noConstruction)) expect(l.text, l.text).not.toMatch(blank);
        }
      }
    }
  });
});
