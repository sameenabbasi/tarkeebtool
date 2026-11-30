import type { IsmEntry, ParticleEntry, VerbEntry } from '../schema/vocab.ts';

export * from './facts.ts';

export type Bank = 'ism' | 'fil' | 'harf';

/**
 * Starting values for a Notes card or a new bank entry. Only the word itself is filled in,
 * exactly as written; the learner types everything else (decided 2026-11-22). No fact is
 * recorded, the verb form included: it stays "Not set" until the learner chooses one (decided
 * 2026-11-30; it used to start at باب 1 because the table needed one).
 */
export function blankEntry(bank: 'ism', word?: string): IsmEntry;
export function blankEntry(bank: 'fil', word?: string): VerbEntry;
export function blankEntry(bank: 'harf', word?: string): ParticleEntry;
export function blankEntry(bank: Bank, word?: string): IsmEntry | VerbEntry | ParticleEntry;
export function blankEntry(bank: Bank, word = ''): IsmEntry | VerbEntry | ParticleEntry {
  if (bank === 'ism') {
    return {
      singular: word,
      soundPlurals: [],
      brokenPlurals: [],
      english: '',
      root: [],
      facts: {},
    };
  }
  if (bank === 'fil') {
    return { past: word, present: '', masdars: [], english: '', root: [], facts: {} };
  }
  return { particle: word, meaning: '', facts: {} };
}
