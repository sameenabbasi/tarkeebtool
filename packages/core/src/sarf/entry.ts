/**
 * A vocab bank entry's facts (the `facts` map: the same `attr/…` → value pairs a word carries)
 * and "Use this entry", which copies them onto a word as one undoable step. The bank is the
 * learner's own lexicon: nothing is looked up or guessed (docs/decisions.md 2026-11-22: the
 * Notes card fills in only the word as written; the learner applies an entry by their own action).
 */

import type { AttrValue, Id, TermId } from '../model/doc.ts';
import type { Op } from '../ops/ops.ts';
import { attributeOf, babOf, findValue, registry } from '../registry/index.ts';
import { type AttrMap, appliesTo, choosableValues, valuesFor } from './attributes.ts';

/** The class a bank stands for: nouns, verbs, particles. */
export const BANK_CLASS = { ism: 'class/ism', fil: 'class/fiil', harf: 'class/harf' } as const;
export type BankKind = keyof typeof BANK_CLASS;

/** The attributes a bank entry may hold: lexical ones that a word of the bank's class takes. */
export const entryAttributes = (bank: BankKind) =>
  registry.attributes.filter((a) => a.lexical && appliesTo(a, BANK_CLASS[bank]));

/** Why a facts map is refused, one line per problem; empty when it is fine. */
export function entryFactsErrors(bank: BankKind, facts: AttrMap): string[] {
  const allowed = new Set(entryAttributes(bank).map((a) => a.id));
  const errors: string[] = [];
  for (const [key, value] of Object.entries(facts)) {
    const a = attributeOf(key);
    if (!a || !allowed.has(key)) {
      errors.push(`${key}: not a fact a ${bank} entry holds`);
      continue;
    }
    if (value === undefined) continue;
    const list = Array.isArray(value) ? value : [value];
    if (Array.isArray(value) !== !!a.list) {
      errors.push(`${key}: ${a.list ? 'a list of letters' : 'one value'} expected`);
      continue;
    }
    if (a.values_from === 'bab') {
      for (const v of list) if (!babOf(v)) errors.push(`${key}: unknown verb form ${v}`);
    } else if (a.values_from === 'lexgroup') {
      for (const v of list)
        if (!registry.lexgroups.some((l) => l.id === v))
          errors.push(`${key}: unknown lexical group ${v}`);
    } else if (!a.open && a.values) {
      const ok = new Set(choosableValues(valuesFor(a, BANK_CLASS[bank])).map((v) => v.id));
      for (const v of list) if (!ok.has(v)) errors.push(`${key}: ${v} is not one of its values`);
    }
  }
  return errors;
}

type EntrySet = Extract<Op, { op: 'attr.set' }> & { value: AttrValue };

/**
 * "Use this entry": the entry's facts that a word of class `cls` takes, as one batch (one undo
 * step). Facts already on the word with the same value are left alone; null when nothing changes.
 */
export function entryOps(
  nodeId: Id,
  cls: TermId | undefined,
  have: AttrMap | undefined,
  facts: AttrMap,
): { op: 'batch'; label: 'entry'; ops: EntrySet[] } | null {
  const ops: EntrySet[] = [];
  for (const [attr, value] of Object.entries(facts)) {
    const a = attributeOf(attr);
    if (!a?.lexical || value === undefined || !appliesTo(a, cls, have)) continue;
    if (JSON.stringify(have?.[attr]) === JSON.stringify(value)) continue;
    ops.push({ op: 'attr.set', target: { node: nodeId }, attr, value });
  }
  return ops.length ? { op: 'batch', label: 'entry', ops } : null;
}

/** The facts on which a word differs from its entry (for the Notes card's note). */
export function entryDifferences(
  cls: TermId | undefined,
  have: AttrMap | undefined,
  facts: AttrMap,
): TermId[] {
  return Object.entries(facts).flatMap(([attr, value]) => {
    const a = attributeOf(attr);
    const mine = have?.[attr];
    if (!a?.lexical || mine === undefined || value === undefined || !appliesTo(a, cls, have))
      return [];
    return JSON.stringify(mine) === JSON.stringify(value) ? [] : [attr];
  });
}

/** A value's label for any attribute, closed list or registry id (bāb, lexical group). */
export function factLabel(attr: TermId, value: string): string {
  const a = attributeOf(attr);
  if (a?.values_from === 'bab') return babOf(value)?.ar ?? value;
  if (a?.values_from === 'lexgroup')
    return registry.lexgroups.find((l) => l.id === value)?.ar ?? value;
  return findValue(a?.values, value)?.ar ?? value;
}
