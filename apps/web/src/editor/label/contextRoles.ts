import { type Part, partsInOrder, type View } from '@tarkeeb/core';

/**
 * Roles a part's neighbours make likely, best first, for the top of the label shortlist. The
 * shortlist used to start with the same five roles for every اسم (فاعل، مبتدأ، خبر، مفعول به، مجرور),
 * wherever it stood. Now it reads the words around it the way a student does:
 *
 * - after a حرف جر: مجرور. After هذا / هذه…: مشار إليه. After a verb: فاعل, then مفعول به.
 * - the same word again: تأكيد. After a حرف عطف: معطوف. After a مبتدأ: خبر.
 * - two nouns together: both definite or both indefinite reads as موصوف and صفة; an indefinite one
 *   before a definite one as مضاف and مضاف إليه.
 * - after كان or إنّ (or a sister) a few parts back: its اسم and خبر, after what the next-door words
 *   say; on such a word, فعل ناقص or الحرف المشبه بالفعل. An ordinary verb or a حرف جر stops it.
 * - by form alone: في، من، إلى… حرف جر; و / ف first in the sentence حرف استئناف, later حرف عطف;
 *   جدًّا مفعول مطلق; هذا اسم الإشارة; هل استفهام; لا، لم، لن نفي; قد التوقع.
 *
 * A role another word already has, among those a sentence has once (اسم كان, فاعل…), is not
 * offered again. These are only suggestions, put first: nothing is set for the learner, and every
 * role stays one search away. Neighbours are read by the label the learner gave them, or failing
 * that by their written form: a light check on the common forms, not a parser.
 */
export function contextRoles(view: View, part: Part): string[] {
  const parts = partsInOrder(view).filter((p) => p.node.kind === 'leaf');
  const i = parts.findIndex((p) => p.id === part.id);
  const prev = i > 0 ? parts[i - 1] : undefined;
  const next = i >= 0 ? parts[i + 1] : undefined;
  const taken = new Set(parts.filter((p) => p.id !== part.id).map((p) => p.role));
  const out: string[] = [];
  const add = (...roles: string[]) => {
    for (const r of roles) if (!(ONCE.has(r) && taken.has(r))) out.push(r);
  };
  const w = plain(part.text);
  const isHarf = part.type === 'harf' || (!part.type && HARF[w] !== undefined);

  if (part.type === 'fiil') {
    add(isKana(part.text) ? 'role/fiil_naqis' : 'role/fiil');
    return dedupe(out);
  }
  if (isHarf || part.type === 'harf') {
    if (isInna(part.text)) return ['role/harf_nasikh'];
    if ((w === 'و' || w === 'ف') && i === 0) add('role/harf_istinaf', 'role/harf_atf');
    else if (w === 'و' || w === 'ف' || w === 'ثم' || w === 'أو')
      add('role/harf_atf', 'role/harf_hal');
    const own = HARF[w];
    if (own) add(...own);
    return dedupe(out);
  }

  // An اسم (or a word with no type yet): first what its neighbours say, then what governs it from
  // further back (a word right after a حرف جر is its مجرور, not كان's اسم).
  if (prev && isJarr(prev)) add('role/majrur');
  if (DEMONSTRATIVE.has(w)) add('role/ism_ishara');
  if (prev && (prev.role === 'role/ism_ishara' || DEMONSTRATIVE.has(plain(prev.text))))
    add('role/mushar_ilayh');
  if (ABSOLUTE.has(w)) add('role/maful_mutlaq', 'role/hal');
  if (prev && prev.type === 'ism' && plain(prev.text) === w) add('role/tawkid');
  if (prev && (prev.role === 'role/harf_atf' || /^(و|ف|ثم|أو)$/.test(plain(prev.text))) && i > 1)
    add('role/matuf');
  if (prev?.role === 'role/mubtada') add('role/khabar');
  if (prev?.role === 'role/mudaf') add('role/mudaf_ilayh');
  if (prev?.role === 'role/manut' || prev?.role === 'role/naat') add('role/naat');
  if (prev?.type === 'fiil' && !isKana(prev.text)) add('role/fail', 'role/maful_bih');
  if (prev?.role === 'role/fail') add('role/maful_bih');
  // Two nouns side by side: the same definiteness reads as a description, an indefinite noun
  // before a definite one as an إضافة.
  const nounBefore =
    prev && prev.type === 'ism' && !isJarr(prev) && !DEMONSTRATIVE.has(plain(prev.text));
  if (nounBefore && definite(prev.text) === definite(part.text)) add('role/naat');
  if (nounBefore && !definite(prev.text) && definite(part.text)) add('role/mudaf_ilayh');
  const nounAfter =
    next && next.type !== 'fiil' && next.type !== 'harf' && !ABSOLUTE.has(plain(next.text));
  if (nounAfter && next && !DEMONSTRATIVE.has(w)) {
    if (!definite(part.text) && definite(next.text)) add('role/mudaf');
    else if (definite(part.text) === definite(next.text) && plain(next.text) !== w)
      add('role/manut');
  }
  // The first noun of a sentence with no verb before it.
  const first = parts
    .slice(0, Math.max(i, 0))
    .every((p) => p.type === 'harf' || HARF[plain(p.text)]);
  if (!(prev && isJarr(prev))) add(...governed(parts, part));
  if (first && i >= 0) add('role/mubtada');
  return dedupe(out);
}

/** The اسم and خبر of the nearest كان or إنّ a few parts back (none past an ordinary verb). */
function governed(parts: Part[], part: Part): string[] {
  const before = parts.filter((p) => p.order < part.order).slice(-WINDOW);
  for (const p of before.reverse()) {
    if (p.role === 'role/fiil_naqis' || (p.type !== 'ism' && isKana(p.text)))
      return ['role/ism_kana', 'role/khabar_kana'];
    if (p.role === 'role/harf_nasikh' || (p.type !== 'ism' && isInna(p.text)))
      return ['role/ism_inna', 'role/khabar_inna'];
    if (p.type === 'fiil') return [];
  }
  return [];
}

const dedupe = (xs: string[]) => [...new Set(xs)];

/** Roles a sentence (or one governor) has once, so not offered again once given. */
const ONCE = new Set([
  'role/ism_kana',
  'role/khabar_kana',
  'role/ism_inna',
  'role/khabar_inna',
  'role/fail',
  'role/mubtada',
]);

/** Particles by their written form, with the roles they usually have. */
const HARF: Record<string, string[]> = Object.fromEntries([
  ...['في', 'من', 'إلى', 'عن', 'على', 'ب', 'ل', 'ك', 'حتى', 'منذ', 'مذ', 'رب'].map((h) => [
    h,
    ['role/harf_jarr'],
  ]),
  ['هل', ['role/harf_istifham']],
  ['أ', ['role/harf_istifham']],
  ['لا', ['role/harf_nafy', 'role/harf_nahy']],
  ['ما', ['role/harf_nafy']],
  ['لم', ['role/harf_jazim', 'role/harf_nafy']],
  ['لن', ['role/harf_nasib', 'role/harf_nafy']],
  ['قد', ['role/harf_tahqiq']],
  ['س', ['role/harf_istiqbal']],
  ['سوف', ['role/harf_istiqbal']],
  ['أن', ['role/harf_masdari', 'role/harf_nasib']],
  ['يا', ['role/harf_nida']],
  ['إلا', ['role/adat_istithna']],
  ['لكن', ['role/harf_istidrak']],
  ['بل', ['role/harf_idrab']],
  ['و', []],
  ['ف', []],
  ['ثم', []],
  ['أو', []],
]);

const isJarr = (p: Part) =>
  p.role === 'role/harf_jarr' ||
  (p.type !== 'ism' && HARF[plain(p.text)]?.[0] === 'role/harf_jarr');

const DEMONSTRATIVE = new Set(['هذا', 'هذه', 'ذلك', 'تلك', 'هؤلاء', 'أولئك', 'هذان', 'هاتان']);

/** Words read as مفعول مطلق (or a حال) by their form: جدًّا and its like. */
const ABSOLUTE = new Set(['جدا', 'كثيرا', 'قليلا', 'أيضا']);

/** Has the article (الـ, or لل after a ل): a rough sign of a definite noun. */
const definite = (text: string) => /^(ال|لل)/.test(plain(text));

/** The bare word without its shadda either, for lookups by form. */
const plain = (text: string) => bare(text).split(SHADDA).join('');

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
