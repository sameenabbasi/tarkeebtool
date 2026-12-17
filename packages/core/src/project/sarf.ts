/**
 * The «الصرف» section of the generated text (registry `proj/sarf_word`, docs/HANDOFF-sarf.md §6):
 * al-Jadwal's split, where the iʿrāb line says only what decides the sign and a block of its own
 * says the rest of a word's form. One line per word, in reading order, that records its verb form,
 * lemma, pattern or a sound change: «مَالِكِ: اسم فاعل من ملك، باب ضرب، وزنه فاعل.»
 *
 * Every word of wording is a template in the registry; this file chooses which applies. It says
 * only what the learner recorded: a word with none of these facts has no line, and nothing is
 * worked out from the word's letters.
 */

import { segmentWord } from '../model/derive.ts';
import type { AnalysisDoc, Id, Node, Position, Segment } from '../model/doc.ts';
import { makeView, type View, type ViewSpec } from '../model/view.ts';
import { babOf, classAncestry, rootClass, TARKIB } from '../registry/index.ts';
import { babLabel } from '../sarf/bab.ts';
import { numberSigha } from '../sarf/sigha.ts';
import { analysisFacts, type WordFacts } from './facts.ts';
import { styleOf } from './wording.ts';

export const SARF_PROJECTION = 'proj/sarf_word';

/** The templates this renderer fills and the slots it supplies (checked by registry.test.ts). */
export const SARF_TEMPLATES: Record<string, readonly string[]> = {
  word: ['label', 'body'],
  body: ['parts'],
  sep: [],
  implicit_label: ['text'],
  no_text: [],
  kind: ['class', 'lemma'],
  plural: ['lemma'],
  lemma: ['lemma'],
  bab: ['label'],
  bab_pattern: ['pattern'],
  bab_pattern_verb: ['pattern'],
  bab_pattern_noun: ['pattern'],
  wazn: ['wazn'],
  ilal: ['ilal'],
  asl: ['asl'],
};

/** The facts that give a word a line of its own here (a kind alone never does). */
export const SARF_FACTS = [
  'attr/verb_form',
  'attr/lemma',
  'attr/wazn',
  'attr/ilal',
  'attr/asl',
] as const;

export interface SarfLine {
  /** The leaf or implicit node the line describes. */
  nodeId: Id;
  /** Position (محل) in the parent, for colour, as the iʿrāb's word lines have it. */
  position: Position | undefined;
  /** The word as written (or the implicit text in brackets). */
  label: string;
  body: string;
  text: string;
}

/** Collectives: a singular word whose lemma is no singular of it (قوم, Tasheel p. 71). */
const COLLECTIVE = new Set(['ism_jam', 'ism_jins_jami']);

/** A free-text fact as written; a recorded list (none of these is one) is not said. */
const text = (n: Node, key: string) => {
  const v = n.kind === 'leaf' || n.kind === 'implicit' ? n.attrs?.[key] : undefined;
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
};

export function sarf(doc: AnalysisDoc, spec: ViewSpec | View = {}): SarfLine[] {
  // Most analyses record no word's form: say so without building the view's facts (the text is
  // projected again after every edit).
  if (!Object.values(doc.nodes).some((n) => SARF_FACTS.some((k) => text(n, k)))) return [];
  const view = 'resolve' in spec ? spec : makeView(doc, spec);
  const s = styleOf(SARF_PROJECTION);

  const wordText = (n: Node) =>
    n.kind === 'leaf'
      ? segmentWord(doc, doc.segments[n.segmentId] as Segment)
      : n.kind === 'implicit'
        ? s.t('implicit_label', { text: n.text ?? s.t('no_text') })
        : '';

  /** «اسم فاعل من ملك»; «جمع عالم» for a plural of no stated kind; «من …» otherwise. */
  const kindOf = (n: WordFacts['node']) => {
    const lemma = text(n, 'attr/lemma');
    // A plain «فعل» with the deprecated tense recorded is that tense's class (as the narrative).
    const tense = text(n, 'attr/tense');
    const cls = n.wordClass === 'class/fiil' && tense ? `class/fiil_${tense}` : n.wordClass;
    const said = cls && s.word('kind', cls) ? s.label(cls) : '';
    if (said) return s.t('kind', { class: said, lemma });
    if (!lemma) return undefined;
    const number = text(n, 'attr/number');
    return numberSigha(number) === 'plural' && !COLLECTIVE.has(number ?? '')
      ? s.t('plural', { lemma })
      : s.t('lemma', { lemma });
  };

  /**
   * «باب ضرب» for a simple form; «على وزن أَفْعَلَ» for an enhanced one, the past's pattern: so a
   * word that is not that past says whose («ماضيه …» for a verb, «فعله …» for a noun).
   */
  const babSaid = (n: WordFacts['node']) => {
    const b = babOf(text(n, 'attr/verb_form'));
    if (!b) return undefined;
    if (b.kind !== 'mazid') return s.t('bab', { label: babLabel(b.id, TARKIB) });
    const tense = text(n, 'attr/tense');
    const cls = n.wordClass === 'class/fiil' && tense ? `class/fiil_${tense}` : n.wordClass;
    const ancestry = classAncestry(cls);
    const key =
      rootClass(cls) === 'ism'
        ? 'bab_pattern_noun'
        : ancestry.includes('class/fiil_mudari') || ancestry.includes('class/fiil_amr')
          ? 'bab_pattern_verb'
          : 'bab_pattern';
    return s.t(key, { pattern: b.past });
  };

  const lines: SarfLine[] = [];
  for (const w of analysisFacts(view).words) {
    const n = w.node;
    if (!SARF_FACTS.some((k) => text(n, k))) continue;
    /** A template whose one slot is a recorded fact; nothing when it is not recorded. */
    const said = (key: string, attr: string) => {
      const value = text(n, attr);
      return value ? s.t(key, { [key]: value }) : undefined;
    };
    const parts = [
      kindOf(n),
      babSaid(n),
      said('wazn', 'attr/wazn'),
      said('ilal', 'attr/ilal'),
      said('asl', 'attr/asl'),
    ].filter(Boolean);
    // A verb form that is not a known bāb, and nothing else: nothing to say.
    if (!parts.length) continue;
    const label = wordText(n);
    const body = s.t('body', { parts: parts.join(s.t('sep')) });
    lines.push({
      nodeId: n.id,
      position: w.position,
      label,
      body,
      text: s.t('word', { label, body }),
    });
  }
  return lines;
}

/** The «الصرف» section's heading: the projection's own name. */
export const sarfHeading = () => styleOf(SARF_PROJECTION).projection.ar ?? '';
