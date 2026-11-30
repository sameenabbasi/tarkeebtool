import { z } from 'zod';
import { type BankKind, entryFactsErrors } from '../sarf/entry.ts';

const text = z.string().trim().min(1);

/**
 * Root letters: empty while unknown, otherwise three or four for a verb and up to five for a
 * noun (Shāfiya p. 6; attr/root).
 */
const root = (max: 4 | 5) =>
  z
    .array(z.string().trim().min(1))
    .max(max, `A root has 3 to ${max} letters`)
    .refine((r) => r.length === 0 || r.length >= 3, `A root has 3 to ${max} letters`)
    .default([]);

/**
 * An entry's facts: the same registry `attr/…` → value pairs a word carries (registry 0.3,
 * docs/decisions.md "Ṣarf"). Which attributes a bank may hold, and their values, is checked by
 * `entryFactsErrors`. The root is not repeated here: it has its own field.
 */
const facts = z.record(z.string(), z.union([z.string(), z.array(z.string())])).optional();

/** A readable issue on `facts` for every problem `entryFactsErrors` finds. */
const checkFacts =
  (bank: BankKind) =>
  (entry: { facts?: Record<string, string | string[]> }, ctx: z.RefinementCtx) => {
    const map = entry.facts ?? {};
    const errors = entryFactsErrors(bank, map);
    if ('attr/root' in map)
      errors.push('attr/root: kept in the entry’s root letters, not in its facts');
    for (const message of errors) ctx.addIssue({ code: 'custom', path: ['facts'], message });
  };

export const IsmEntry = z
  .object({
    singular: text,
    soundPlurals: z.array(text).default([]),
    brokenPlurals: z.array(text).default([]),
    english: z.string().default(''),
    root: root(5),
    facts,
    note: z.string().optional(),
  })
  .superRefine(checkFacts('ism'));
export type IsmEntry = z.infer<typeof IsmEntry>;

/** A verb's form (bāb) is the fact `attr/verb_form`; unset until the learner chooses one. */
export const VerbEntry = z
  .object({
    past: text,
    present: text,
    masdars: z.array(text).default([]),
    english: z.string().default(''),
    root: root(4),
    facts,
    note: z.string().optional(),
  })
  .superRefine(checkFacts('fil'));
export type VerbEntry = z.infer<typeof VerbEntry>;

export const ParticleEntry = z
  .object({
    particle: text,
    meaning: text,
    facts,
    note: z.string().optional(),
  })
  .superRefine(checkFacts('harf'));
export type ParticleEntry = z.infer<typeof ParticleEntry>;
