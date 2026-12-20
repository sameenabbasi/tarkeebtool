import { type Part, partsInOrder, type View } from '@tarkeeb/core';

/**
 * Roles the words before a part make likely, for the top of the label shortlist: after كان (or a
 * sister) its اسم and خبر, after إنّ (or a sister) its اسم and خبر; and on such a word itself,
 * فعل ناقص or الحرف المشبه بالفعل. A role another word already has is not offered again. Only a suggestion, put first: nothing is decided and every role
 * stays one search away. The governor is found by the label the learner gave it, or failing that
 * by its written form (a light check on the common forms, not a parser).
 */
export function contextRoles(view: View, part: Part): string[] {
  const parts = partsInOrder(view);
  if (part.type === 'fiil' && isKana(part.text)) return ['role/fiil_naqis'];
  if (part.type === 'harf' && isInna(part.text)) return ['role/harf_nasikh'];
  if (part.type && part.type !== 'ism') return [];
  // The nearest governor, a few parts back: what it governs follows it closely. An ordinary verb
  // in between governs what follows it instead (كان آزر يبيع الأصنام: الأصنام is يبيع's).
  const before = parts.filter((p) => p.order < part.order).slice(-WINDOW);
  const taken = new Set(parts.filter((p) => p.id !== part.id).map((p) => p.role));
  const open = (roles: string[]) => roles.filter((r) => !taken.has(r));
  for (const p of before.reverse()) {
    if (p.role === 'role/fiil_naqis' || (p.type !== 'ism' && isKana(p.text)))
      return open(['role/ism_kana', 'role/khabar_kana']);
    if (p.role === 'role/harf_nasikh' || (p.type !== 'ism' && isInna(p.text)))
      return open(['role/ism_inna', 'role/khabar_inna']);
    if (p.type === 'fiil') return [];
  }
  return [];
}

/** How far back a governor is looked for (its ism usually comes next, its khabar soon after). */
const WINDOW = 5;

/** Vowel marks and tatweel; shadda is kept apart (it tells إنّ from إنْ). */
const VOWELS = /[\u064B-\u0650\u0652\u0670\u0640]/g;
const SHADDA = '\u0651';

/** The word without vowels, without a leading و or ف (وكانوا → كانوا) unless that is all of it. */
function bare(text: string): string {
  const w = text.replace(VOWELS, '').replace(/[()]/g, '').trim();
  return /^[وف].{2,}/.test(w) ? w.slice(1) : w;
}

/** كان and its sisters, past and present, with the person endings they take. */
const KANA_STEMS = [
  'كان',
  'كن',
  'كون',
  'يكون',
  'تكون',
  'أكون',
  'نكون',
  'يكن',
  'تكن',
  'أصبح',
  'يصبح',
  'تصبح',
  'أضحى',
  'ظل',
  'يظل',
  'تظل',
  'أمسى',
  'بات',
  'صار',
  'يصير',
  'تصير',
  'ليس',
  'لس',
  'مازال',
  'زال',
  'يزال',
  'تزال',
  'دام',
];
const KANA_ENDINGS = ['', 'ا', 'وا', 'ت', 'تم', 'تما', 'تن', 'ن', 'نا', 'ي', 'ون', 'ين', 'ان'];

export function isKana(text: string): boolean {
  const w = bare(text).replace(SHADDA, '');
  if (w === 'لس') return false;
  return KANA_STEMS.some((s) => KANA_ENDINGS.some((e) => w === s + e));
}

/** إنّ and its sisters: إنّ أنّ كأنّ لكنّ with their shadda (an attached pronoun may follow), ليت, لعل. */
export function isInna(text: string): boolean {
  const w = bare(text);
  if (/^(إن|أن|كأن|لكن)\u0651/.test(w)) return true;
  const plain = w.replace(SHADDA, '');
  return /^(ليت|لعل)/.test(plain);
}
