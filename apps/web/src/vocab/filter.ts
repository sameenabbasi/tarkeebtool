import {
  type IsmEntry,
  latinQuery,
  type ParticleEntry,
  stripMarks,
  type VerbEntry,
} from '@tarkeeb/core';
import type { BankSlug, EntryTypes } from '../app/api.ts';

/** Tashkeel and case are ignored, as they always were in this filter. */
const norm = (s: string) => stripMarks(s).toLowerCase();

/** Everything a bank's filter looks at, in one string: the Arabic forms, the root and the English. */
function haystack(bank: BankSlug, e: EntryTypes[BankSlug]): string {
  if (bank === 'isms') {
    const i = e as IsmEntry;
    return [i.singular, ...i.soundPlurals, ...i.brokenPlurals, i.english, i.root.join('')].join(
      ' ',
    );
  }
  if (bank === 'verbs') {
    const v = e as VerbEntry;
    return [v.past, v.present, ...v.masdars, v.english, v.root.join('')].join(' ');
  }
  const p = e as ParticleEntry;
  return [p.particle, p.meaning].join(' ');
}

/** The entry's Arabic, one word per field (the root as its letters joined): what a query typed in
 * Latin letters is read against. */
export function arabicFields(bank: BankSlug, e: EntryTypes[BankSlug]): string[] {
  if (bank === 'isms') {
    const i = e as IsmEntry;
    return [i.singular, ...i.soundPlurals, ...i.brokenPlurals, i.root.join('')];
  }
  if (bank === 'verbs') {
    const v = e as VerbEntry;
    return [v.past, v.present, ...v.masdars, v.root.join('')];
  }
  return [(e as ParticleEntry).particle];
}

/**
 * Does the bank's search box match this entry? The query as typed is a substring of its Arabic,
 * root or English (as before); a query typed in Latin letters is also read as Arabic, by the scheme
 * of core text/latin.ts, and matched against its Arabic forms, so `ktb` finds كتب and كتاب and
 * `kitab` finds كتاب, without an Arabic keyboard. An empty query matches everything.
 */
export function entryMatches(bank: BankSlug, e: EntryTypes[BankSlug], query: string): boolean {
  const q = norm(query.trim());
  if (!q) return true;
  if (norm(haystack(bank, e)).includes(q)) return true;
  return latinQuery(query)?.some(arabicFields(bank, e)) ?? false;
}
