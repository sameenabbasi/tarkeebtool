/**
 * The tarkīb narrative (spec §10.6, registry `proj/tarkib_narrative_en`): every word with its
 * label and English gloss, then one sentence per join, bottom-up, ending with the sentence's
 * name, in the formulas of *Solving Tarkeeb*. A verb is described by tense, voice, the bāb of
 * an enhanced form (the book never names a simple one) and word form;
 * a جار ومجرور is «Connected with» what it attaches to; a clause names itself and then «in turn
 * becomes» its role; a group is the part «of» the word it belongs to. The other ways of
 * analysing a part are noted at the end.
 *
 * This projection is the reference; its output for the examples is pinned in
 * test/fixtures/narrative. Every word of wording is a template in the registry
 * (`projections.yaml`); this file chooses which template applies. It reads only what the
 * learner recorded and what follows from their tree; it adds no analysis. A part or group that
 * is not labelled yet has no line: the text never prints a blank.
 */

import { segmentWord, surfaceText } from '../model/derive.ts';
import type { AnalysisDoc, CompositionNode, Id, Node, Segment, TermId } from '../model/doc.ts';
import { makeView, type View, type ViewChild, type ViewSpec } from '../model/view.ts';
import {
  attributeOf,
  babOf,
  categoryOf,
  classAncestry,
  facetOf,
  proseLabel,
  qualifierLabel,
  roleOf,
  rootClass,
  valuePath,
} from '../registry/index.ts';
import { numberSigha } from '../sarf/sigha.ts';
import { analysisFacts } from './facts.ts';
import { type Style, styleOf } from './wording.ts';

export const NARRATIVE_PROJECTION = 'proj/tarkib_narrative_en';

/** The templates this renderer fills and the slots it supplies (checked by registry.test.ts). */
export const NARRATIVE_TEMPLATES: Record<string, readonly string[]> = {
  term: ['label', 'gloss'],
  leaf: ['word', 'term'],
  verb: ['word', 'tense', 'voice', 'gloss', 'bab', 'sigha', 'sigha_gloss', 'role'],
  verb_gloss: ['voice', 'tense'],
  bab: ['label'],
  bab_sigha: ['label'],
  sigha: ['number', 'gender', 'person'],
  sigha_gloss: ['number', 'gender', 'person'],
  leaf_two: ['word', 'class', 'role'],
  word_form: ['word', 'class'],
  pronoun_inside: ['pronoun', 'host', 'text', 'role'],
  host_it: [],
  host_word: ['word'],
  implied: ['text', 'role', 'kind'],
  implied_blank: ['role', 'kind'],
  no_text: [],
  single: ['surface', 'role'],
  joined: ['head', 'rest'],
  joined_word: ['head', 'rest'],
  and: [],
  join: ['joined', 'role', 'of'],
  of: ['term'],
  of_note: ['gloss', 'word'],
  of_word: ['word'],
  attach: ['joined', 'role', 'target'],
  attach_elided: ['joined', 'role', 'target', 'kind'],
  attach_none: ['joined', 'role'],
  join_clause: ['joined', 'clause', 'role', 'of'],
  sentence: ['joined', 'name', 'function', 'gloss'],
  alternative: ['surface', 'labels'],
  or: [],
};

/**
 * A sentence's name. With a stored structure: «جملة» + the structure + خبرية or إنشائية (the top
 * of the modality tree, so a command is «جملة فعلية إنشائية», not «جملة فعلية أمر»). Without
 * one, the construction's own tarkīb label («جملة القسم»). Empty when neither is known.
 */
function sentenceName(n: CompositionNode, s: Style): string {
  const f = n.facets ?? {};
  const structure = f['facet/structure'];
  if (structure) {
    const modality = f['facet/modality'];
    return [
      categoryOf('cat/jumla')?.ar,
      s.value('facet/structure', structure).ar,
      modality ? valuePath(facetOf('facet/modality')?.values, modality)[0]?.ar : undefined,
    ]
      .filter(Boolean)
      .join(' ');
  }
  return s.label(n.construction);
}

const capital = (text: string | undefined) =>
  text ? text.charAt(0).toUpperCase() + text.slice(1) : undefined;

/** A verb's word-form number for a recorded number (attr/number values' `sigha`). */
const sighaNumber = (number: string) => numberSigha(number);

export interface NarrativeLine {
  text: string;
  /** The node the line describes (a leaf, implicit node, composition, or a choice for a note). */
  nodeId: string;
  kind: 'word' | 'join' | 'sentence' | 'note';
}

export function narrative(doc: AnalysisDoc, spec: ViewSpec | View = {}): NarrativeLine[] {
  const view = 'resolve' in spec ? spec : makeView(doc, spec);
  const facts = analysisFacts(view);
  const s = styleOf(NARRATIVE_PROJECTION);
  const lines: NarrativeLine[] = [];
  const push = (kind: NarrativeLine['kind'], nodeId: Id, text: string) =>
    lines.push({ text, nodeId, kind });

  /** A term with its gloss: «مضاف (Possessed)». */
  const term = (label: string | undefined, gloss: string | undefined) =>
    label ? s.t('term', { label, gloss }) : '';

  /** A role as said, with its qualifiers and gloss: «فاعل مقدم (Advanced Doer)». */
  const roleTerm = (k: Pick<ViewChild, 'role' | 'qualifiers'> | undefined, form?: string) => {
    if (!k?.role) return '';
    const base = (form ? s.form(k.role, form) : undefined) ?? s.label(k.role);
    if (!base) return '';
    const quals = k.qualifiers.flatMap((id) => {
      const ar = qualifierLabel(id, k.role);
      return ar ? [{ ar: proseLabel(ar), en: s.gloss(id) }] : [];
    });
    const gloss = s.gloss(k.role);
    return term(
      [base, ...quals.map((q) => q.ar)].join(' '),
      gloss && quals.every((q) => q.en) ? [...quals.map((q) => q.en), gloss].join(' ') : gloss,
    );
  };

  /** A node as quoted in a sentence: a word in its own form, a group as written. */
  const quoted = (n: Node) =>
    n.kind === 'leaf'
      ? segmentWord(doc, doc.segments[n.segmentId] as Segment)
      : n.kind === 'implicit'
        ? (n.text ?? s.t('no_text'))
        : surfaceText(view, n);

  const kindTerm = (kind: string) => {
    const v = s.value('attr/implicit_kind', kind);
    return term(v.ar, v.en);
  };

  /** « of the جر (Preposition, which is “بِ”)»: the sibling this node's role belongs to. */
  const ofPhrase = (id: Id): string => {
    const whose = facts.get(id)?.of;
    const other = whose ? facts.get(whose) : undefined;
    if (!other) return '';
    const role = other.edge?.role;
    // A whole group is named only where the role itself belongs to it (the خبر of a مبتدأ); a
    // follower is not said to be "of" the long group it follows.
    const mine = facts.get(id)?.edge?.role;
    if (other.kind === 'group' && !(role && roleOf(mine)?.of?.includes(role))) return '';
    const word = quoted(other.node);
    const label = (role ? s.form(role, 'join') : undefined) ?? s.label(role);
    return label
      ? s.t('of', { term: term(label, s.t('of_note', { gloss: s.gloss(role), word })) })
      : s.t('of_word', { word });
  };

  const verbLine = (n: Node & { kind: 'leaf' }, k: ViewChild | undefined, word: string) => {
    const a = n.attrs ?? {};
    const str = (key: string) => (typeof a[key] === 'string' ? (a[key] as string) : undefined);
    const tense = str('attr/tense');
    // A plain «فعل» with a recorded tense is said as that tense's class («فعل ماض»).
    const cls = n.wordClass === 'class/fiil' && tense ? `class/fiil_${tense}` : n.wordClass;
    const voice = s.value('attr/voice', str('attr/voice'));
    const number = str('attr/number');
    const person = str('attr/person');
    const gender = person === 'mutakallim' ? undefined : str('attr/gender');
    const parts = attributeOf('attr/sigha')?.label_parts;
    const key = number ? sighaNumber(number) : undefined;
    const known = !!key && !!person && (!!gender || person === 'mutakallim');
    // «on بَابُ الْإِفْعَالِ»: an enhanced form, by the book's own name for it (school/tarkib).
    const form = babOf(str('attr/verb_form'));
    return s.t('verb', {
      word,
      tense: s.label(cls),
      voice: voice.ar,
      gloss: capital(s.t('verb_gloss', { voice: voice.en, tense: s.gloss(cls) })),
      bab:
        form?.kind === 'mazid'
          ? s.t(known ? 'bab_sigha' : 'bab', { label: s.label(form.id) })
          : undefined,
      sigha: known
        ? s.t('sigha', {
            number: parts?.number?.[key],
            gender: gender ? parts?.gender?.[gender] : undefined,
            person: parts?.person?.[person],
          })
        : undefined,
      sigha_gloss: known
        ? s.t('sigha_gloss', {
            number: s.word('sigha_en', key),
            gender: gender ? s.word('sigha_en', gender) : undefined,
            person: s.word('sigha_en', person),
          })
        : undefined,
      role: k?.role && k.role !== 'role/fiil' ? roleTerm(k) : undefined,
    });
  };

  const visit = (n: Node, k: ViewChild | undefined, top: boolean) => {
    const role = k?.role ?? null;
    if (n.kind === 'leaf') {
      const word = quoted(n);
      const said = roleTerm(k);
      const klass = term(s.label(n.wordClass), s.gloss(n.wordClass));
      if (rootClass(n.wordClass) === 'fiil') push('word', n.id, verbLine(n, k, word));
      else if (said && classAncestry(n.wordClass).includes('class/damir'))
        push('word', n.id, s.t('leaf_two', { word, class: klass, role: said }));
      else if (said) push('word', n.id, s.t('leaf', { word, term: said }));
      // A word whose role is named only by the word itself is described by its form.
      else if (role && klass) push('word', n.id, s.t('word_form', { word, class: klass }));
      else if (klass) push('word', n.id, s.t('leaf', { word, term: klass }));
      return;
    }
    if (n.kind === 'implicit') {
      const said = roleTerm(k);
      if (!said) return;
      const hidden = n.implicitKind === 'mustatir' || n.implicitKind === 'contained';
      const inside = hidden ? facts.get(n.id) : undefined;
      const host =
        inside?.kind === 'word' && inside.inside ? facts.get(inside.inside)?.node : undefined;
      if (host)
        push(
          'word',
          n.id,
          s.t('pronoun_inside', {
            pronoun: term(s.label('class/damir'), s.gloss('class/damir')),
            // «inside it» straight after the word's own line; else the word is named.
            host:
              lines.at(-1)?.nodeId === host.id
                ? s.t('host_it')
                : s.t('host_word', { word: quoted(host) }),
            text: quoted(n),
            role: said,
          }),
        );
      else if (n.text)
        push(
          'word',
          n.id,
          s.t('implied', { text: n.text, role: said, kind: kindTerm(n.implicitKind) }),
        );
      else push('word', n.id, s.t('implied_blank', { role: said, kind: kindTerm(n.implicitKind) }));
      return;
    }
    if (n.kind !== 'composition') return;
    const kids = view.children(n);
    for (const c of kids) visit(c.node, c, false);
    const members = kids.filter((c) => !s.silent(c.role));
    // No join until every part of the group that is named in it has its role.
    if (!members.length || members.some((c) => !c.role)) return;
    // A part with no label of its own (كائن) is named by its word.
    const items = members.map((c) => {
      const text = roleTerm(c, 'join');
      return text
        ? { text, byWord: false }
        : { text: s.t('host_word', { word: quoted(c.node) }), byWord: true };
    });
    const [head, ...rest] = items;
    const joined = s.t(head?.byWord ? 'joined_word' : 'joined', {
      head: head?.text,
      rest: rest.map((i) => i.text).join(s.t('and')),
    });
    const structure = n.facets?.['facet/structure'];
    const name = sentenceName(n, s);

    if (top) {
      if (!name) return;
      push(
        'sentence',
        n.id,
        s.t('sentence', {
          joined,
          name,
          function: structure ? s.form(role, 'adj') : undefined,
          gloss: structure ? s.value('facet/structure', structure).en : s.gloss(n.construction),
        }),
      );
      return;
    }
    const becomes = roleTerm(k);
    if (!becomes) return;
    if (items.length === 1) {
      push('join', n.id, s.t('single', { surface: surfaceText(view, n), role: becomes }));
      return;
    }
    if (role === 'role/mutaalliq') {
      const connected = term(s.label(role), s.form(role, 'attach_en') ?? s.gloss(role));
      const to = facts.get(n.id)?.attachTo;
      const target = to ? facts.get(to)?.node : undefined;
      push(
        'join',
        n.id,
        !target
          ? s.t('attach_none', { joined, role: connected })
          : target.kind === 'implicit'
            ? s.t('attach_elided', {
                joined,
                role: connected,
                target: quoted(target),
                kind: kindTerm(target.implicitKind),
              })
            : s.t('attach', { joined, role: connected, target: quoted(target) }),
      );
      return;
    }
    const of = ofPhrase(n.id);
    push(
      'join',
      n.id,
      structure && name
        ? s.t('join_clause', {
            joined,
            clause: term(name, s.value('facet/structure', structure).en),
            role: becomes,
            of,
          })
        : s.t('join', { joined, role: becomes, of }),
    );
  };

  // The text root only lists its sentences; other roots print nothing.
  for (const r of view.roots) {
    if (r.kind === 'composition' && r.construction === 'cx/nass') {
      for (const k of view.children(r)) visit(k.node, k, true);
    }
  }

  // The other ways of analysing a part, one note per choice met in this view.
  for (const { child } of view.parentOf.values()) {
    const choice = child.choiceId ? doc.nodes[child.choiceId] : undefined;
    if (choice?.kind !== 'choice' || !lines.length) continue;
    const others = choice.alternatives
      .filter((a) => a.id !== view.selection[choice.id])
      .map((a) => a.label ?? s.label(a.role as TermId | undefined))
      .filter(Boolean);
    if (others.length)
      push(
        'note',
        choice.id,
        s.t('alternative', {
          surface: surfaceText(view, child.node),
          labels: others.join(s.t('or')),
        }),
      );
  }
  return lines;
}

/** The narrative as plain text, one line per statement. */
export const narrativeText = (doc: AnalysisDoc, spec?: ViewSpec) =>
  narrative(doc, spec)
    .map((l) => l.text)
    .join('\n');
