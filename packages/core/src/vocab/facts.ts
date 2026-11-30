/**
 * The vocab bank's facts on screen (docs/HANDOFF-sarf.md §5, §8): which fields a bank's form
 * asks for, how a recorded fact reads, and what "Use this entry" would set on a word. The facts
 * themselves, their checks and the ops are the ṣarf layer's (`sarf/entry.ts`); this file only
 * chooses and words. Nothing is looked up or guessed: an entry holds what the learner recorded.
 */

import type { Id, TermId } from '../model/doc.ts';
import type { Op } from '../ops/ops.ts';
import { type Attribute, attributeOf, findValue, registry, type Value } from '../registry/index.ts';
import { type AttrMap, choosableValues, courseLabel, valuesFor } from '../sarf/attributes.ts';
import { babLabel } from '../sarf/bab.ts';
import { BANK_CLASS, type BankKind, entryAttributes, entryOps } from '../sarf/entry.ts';

/**
 * The Word facts each bank's form asks for, in order (HANDOFF-sarf §8a). Only those the registry
 * lets the bank hold are shown (`entryAttributes`). Not here: the root (its own letter boxes),
 * the verb form (its own chips, §8b) and the dictionary form (the entry's headword is one). A
 * verb's gender is its word form's (attr/sigha), so the verb bank does not ask for it.
 */
const WORD_FACTS: Record<BankKind, readonly TermId[]> = {
  ism: ['attr/gender', 'attr/gender_kind', 'attr/aql', 'attr/mani_sarf', 'attr/wazn'],
  fil: ['attr/transitivity', 'attr/conjugability', 'attr/lexgroup'],
  harf: [],
};

/** The Word facts fields of a bank's form, from the registry. */
export function wordFactFields(bank: BankKind): Attribute[] {
  const allowed = new Set(entryAttributes(bank).map((a) => a.id));
  return WORD_FACTS[bank].flatMap((id) => {
    const a = attributeOf(id);
    return a && allowed.has(id) ? [a] : [];
  });
}

/**
 * The English names the vocab surfaces give these facts (HANDOFF-sarf §5, §8a: "root ب ي ع ·
 * form (ض)", "Differs from its entry: gender"). Any other attribute is named by the registry's
 * `en`, else its Arabic.
 */
const NAMES: Partial<Record<TermId, string>> = {
  'attr/root': 'root',
  'attr/verb_form': 'form',
  'attr/wazn': 'pattern',
  'attr/gender': 'gender',
  'attr/transitivity': 'transitivity',
  'attr/conjugability': 'conjugability',
  'attr/lexgroup': 'lexical group',
};

/**
 * The order facts are listed in (a preview, a card): the root, the verb form, then each bank's
 * Word facts, then anything else in registry order. jsonb keeps no key order of its own.
 */
const FIRST: readonly TermId[] = [
  'attr/root',
  'attr/verb_form',
  ...WORD_FACTS.ism,
  ...WORD_FACTS.fil,
  ...WORD_FACTS.harf,
];
const orderOf = (attr: TermId) => {
  const i = FIRST.indexOf(attr);
  return i >= 0 ? i : FIRST.length + registry.attributes.findIndex((a) => a.id === attr);
};
/** A facts map's keys in listing order. */
export const factOrder = (facts: AttrMap | undefined): TermId[] =>
  Object.keys(facts ?? {}).sort((a, b) => orderOf(a) - orderOf(b));

/** A fact's name in running English ("gender"). */
export function factName(attr: TermId): string {
  const a = attributeOf(attr);
  return NAMES[attr] ?? a?.en ?? a?.ar ?? attr;
}

/** The registry's Arabic name of a fact, the course's where it gives one («الجذر»). */
export const factNameAr = (attr: TermId) => {
  const a = attributeOf(attr);
  return a ? courseLabel(a) : '';
};

/** One choice of a closed list: the course's pair, Arabic first («غير منصرف · Diptote»). */
export const pairLabel = (v: { ar: string; en?: string; alt?: Value['alt'] }) =>
  v.en ? `${courseLabel(v)} · ${v.en}` : courseLabel(v);

/** A select's options for a fact: its values for the bank's class, headings as groups. */
export interface FactOption {
  value: string;
  label: string;
}
export interface FactOptionGroup {
  label: string;
  options: FactOption[];
}
export function factOptions(bank: BankKind, attr: Attribute): (FactOption | FactOptionGroup)[] {
  const values = valuesFor(attr, BANK_CLASS[bank]);
  return values.map((v) =>
    v.heading
      ? {
          label: pairLabel(v),
          options: choosableValues(v.children ?? []).map((c) => ({
            value: c.id,
            label: pairLabel(c),
          })),
        }
      : { value: v.id, label: pairLabel(v) },
  );
}

/**
 * How a recorded fact reads in the bank (its table, cards and read-only verb): the course's pair,
 * Arabic first («مؤنث · Feminine»); `ar`: the Arabic alone, where room is short (a table cell).
 */
export function factValueLabel(
  attr: TermId,
  value: string | string[],
  style: 'pair' | 'ar' = 'pair',
): string {
  if (Array.isArray(value)) return value.join(' ');
  const a = attributeOf(attr);
  const label = (v: { ar: string; en?: string; alt?: Value['alt'] }) =>
    style === 'pair' ? pairLabel(v) : courseLabel(v);
  if (a?.values_from === 'bab') return babLabel(value, 'course');
  if (a?.values_from === 'lexgroup') {
    const l = registry.lexgroups.find((x) => x.id === value);
    return l ? label(l) : value;
  }
  if (a?.open) return value;
  const v = findValue(a?.values, value);
  return v ? label(v) : value;
}

/** A recorded fact as the bank shows it. */
export interface RecordedFact {
  attr: TermId;
  /** Its name in running English ("gender") and in Arabic («الجنس»). */
  name: string;
  nameAr: string;
  /** Its reading: the pair («مؤنث · Feminine»), the Arabic alone, the English alone if any. */
  value: string;
  ar: string;
  en?: string;
}

/** The facts recorded on an entry, in listing order (`factOrder`), each named and read. */
export function recordedFacts(
  facts: AttrMap | undefined,
  { except = [] }: { except?: TermId[] } = {},
): RecordedFact[] {
  return factOrder(facts).flatMap((attr) => {
    const v = facts?.[attr];
    if (v === undefined || except.includes(attr) || !attributeOf(attr)) return [];
    const value = factValueLabel(attr, v);
    const ar = factValueLabel(attr, v, 'ar');
    const en = value.startsWith(`${ar} · `) ? value.slice(ar.length + 3) : undefined;
    return [{ attr, name: factName(attr), nameAr: factNameAr(attr), value, ar, en }];
  });
}

/** Has the text Arabic letters in it (so it is set with `lang="ar"`)? */
export const hasArabic = (s: string) => /[\u0600-\u06FF]/.test(s);

/**
 * One fact as "Use this entry"'s preview says it: a name where the value alone would not say
 * what it is ("root ب ي ع", "form (ض)", "pattern فاعل"), else the value in the course's English
 * where it has one ("Transitive"), the Arabic otherwise.
 */
export interface FactPhrase {
  name?: string;
  value: string;
}
export function factPhrase(attr: TermId, value: string | string[]): FactPhrase {
  const a = attributeOf(attr);
  if (Array.isArray(value)) return { name: factName(attr), value: value.join(' ') };
  if (a?.values_from === 'bab') return { name: factName(attr), value: babLabel(value, 'course') };
  if (a?.values_from === 'lexgroup')
    return { value: registry.lexgroups.find((l) => l.id === value)?.ar ?? value };
  if (a?.open || !a?.values) return { name: factName(attr), value };
  const v = findValue(a.values, value);
  return { value: v ? (v.en ?? courseLabel(v)) : value };
}

/** A phrase as plain text ("root ب ي ع"). */
export const phraseText = (p: FactPhrase) => (p.name ? `${p.name} ${p.value}` : p.value);

/**
 * The facts "Use this entry" copies: the entry's facts map and its root letters (kept in their
 * own field, attr/root on a word).
 */
export function entryFacts(entry: { facts?: AttrMap; root?: string[] } | undefined): AttrMap {
  if (!entry) return {};
  const root = entry.root?.filter(Boolean) ?? [];
  const all: AttrMap = root.length ? { ...entry.facts, 'attr/root': root } : { ...entry.facts };
  return Object.fromEntries(factOrder(all).map((k) => [k, all[k]]));
}

/**
 * "Use this entry" for a word (HANDOFF-sarf §5): the one batch op, what it sets and what it
 * replaces (the word's own values it overwrites), or null when the entry has nothing the word's
 * class takes that differs from the word.
 */
export interface EntryUse {
  op: Op;
  /** How many facts it sets. */
  count: number;
  sets: FactPhrase[];
  replaces: FactPhrase[];
}
export function entryUse(
  nodeId: Id,
  cls: TermId | undefined,
  have: AttrMap | undefined,
  facts: AttrMap,
): EntryUse | null {
  const op = entryOps(nodeId, cls, have, facts);
  if (op?.op !== 'batch') return null;
  const sets: FactPhrase[] = [];
  const replaces: FactPhrase[] = [];
  for (const o of op.ops) {
    if (o.op !== 'attr.set' || o.value === undefined) continue;
    sets.push(factPhrase(o.attr, o.value));
    const old = have?.[o.attr];
    if (old !== undefined) replaces.push(factPhrase(o.attr, old));
  }
  return { op, count: sets.length, sets, replaces };
}
