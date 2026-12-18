import { describe, expect, it } from 'vitest';
import { arabicReading, LATIN_DIGITS, latinQuery } from '../src/text/latin.ts';

const reading = (q: string) => latinQuery(q)?.reading;
/** The tier a query's reading gives an Arabic label (0 exact … 4 close), or null. */
const tier = (q: string, label: string) => latinQuery(q)?.match(label)?.tier ?? null;

// The scheme, transcribed from the reference (the user's screenshot), row by row. Not derived from
// the code under test.
const DIGRAPHS: [keys: string[], arabic: string][] = [
  [['th', 'v', 'V'], 'ث'],
  [['kh', 'x', 'X'], 'خ'],
  [['dh', '*'], 'ذ'],
  [['gh', 'g', 'G'], 'غ'],
  [['sh', '$'], 'ش'],
];
const CASED: [key: string, arabic: string][] = [
  ['d', 'د'],
  ['D', 'ض'],
  ['z', 'ز'],
  ['Z', 'ظ'],
  ['s', 'س'],
  ['S', 'ص'],
  ['t', 'ت'],
  ['T', 'ط'],
  ['h', 'ه'],
  ['H', 'ح'],
];
const OTHERS: [keys: string[], arabic: string][] = [
  [['a', 'A'], 'ا'],
  [['b', 'B'], 'ب'],
  [['j', 'J'], 'ج'],
  [['7'], 'ح'],
  [['r', 'R'], 'ر'],
  [['w', 'W'], 'و'],
  [['f', 'F'], 'ف'],
  [['q', 'Q'], 'ق'],
  [['k', 'K'], 'ك'],
  [['l', 'L'], 'ل'],
  [['m', 'M'], 'م'],
  [['n', 'N'], 'ن'],
  [['y', 'Y'], 'ي'],
  [['e', 'E', '3'], 'ع'],
];

describe('the scheme: every row of the table', () => {
  // A letter alone is a query; a digit or a symbol needs a letter beside it to be one.
  const typed = (key: string) => (/[a-z]/i.test(key) ? reading(key) : reading(`b${key}`)?.slice(1));

  it.each(DIGRAPHS.flatMap(([keys, ar]) => keys.map((k) => [k, ar] as const)))(
    'double letters and symbols: %s → %s',
    (key, ar) => {
      expect(typed(key)).toBe(ar);
    },
  );
  it.each(CASED)('different cases: %s → %s', (key, ar) => {
    expect(typed(key)).toBe(ar);
  });
  it.each(OTHERS.flatMap(([keys, ar]) => keys.map((k) => [k, ar] as const)))(
    'all other letters: %s → %s',
    (key, ar) => {
      expect(typed(key)).toBe(ar);
    },
  );

  it('the digits of the scheme are 3 and 7', () => {
    expect([...LATIN_DIGITS].sort()).toEqual(['3', '7']);
  });

  it('reads a whole word key by key', () => {
    expect(reading('fa3l')).toBe('فاعل');
    expect(reading('mbtda')).toBe('مبتدا');
    expect(reading('mf3wl')).toBe('مفعول');
    expect(reading('mDaf')).toBe('مضاف');
    expect(reading('7rf')).toBe('حرف');
    expect(reading('$ms')).toBe('شمس');
    expect(reading('*kr')).toBe('ذكر');
  });
});

describe('digraphs: one letter, or two', () => {
  // th kh dh gh sh may be the one letter or the two keys in a row (ت+ه …): both are found.
  it.each([
    ['th', 'ث', 'ته'],
    ['kh', 'خ', 'كه'],
    ['dh', 'ذ', 'ده'],
    ['gh', 'غ', 'غه'],
    ['sh', 'ش', 'سه'],
  ])('%s finds %s and %s', (keys, one, two) => {
    const q = `${keys}q`;
    expect(tier(q, `${one}ق`)).toBe(0);
    expect(tier(q, `${two}ق`)).toBe(0);
    // and the reading shows the single letter
    expect(reading(q)).toBe(`${one}ق`);
  });

  it('a shifted second letter is never a digraph: sH is س + ح, not ش', () => {
    expect(reading('sHq')).toBe('سحق');
    expect(tier('sHq', 'شق')).toBeNull();
    expect(tier('sHq', 'سحق')).toBe(0);
    expect(reading('tHq')).toBe('تحق');
    expect(reading('dHq')).toBe('دحق');
  });

  it('a capital first letter (a phone, caps lock) still makes a digraph, and the split keeps its case', () => {
    // Sh and SH: ش, or ص + ه / ح. Th: ث, or ط + ه.
    expect(reading('Shq')).toBe('شق');
    expect(reading('SHq')).toBe('شق');
    expect(tier('Shq', 'صهق')).toBe(0);
    expect(tier('SHq', 'صحق')).toBe(0);
    expect(tier('Thq', 'طهق')).toBe(0);
    expect(tier('Thq', 'تهق')).toBeNull(); // T is ط, not ت
  });

  it('the split also reaches ة: th finds ت + ة', () => {
    expect(tier('thq', 'تةق')).toBe(0);
  });

  it('g is غ alone and gh is غ or غ + ه', () => {
    expect(reading('gq')).toBe('غق');
    expect(tier('ghq', 'غق')).toBe(0);
    expect(tier('ghq', 'غهق')).toBe(0);
  });

  it('folds a doubled digraph as one letter, without doubling its split reading', () => {
    expect(reading('shsh')).toBe('ش');
    expect(tier('shsh', 'شّ')).toBe(0);
    expect(tier('shsh', 'سهسه')).toBeNull();
  });

  it('three digraphs in a row are found without a combinatorial search', () => {
    expect(tier('shthkh', 'شثخ')).toBe(0);
    expect(tier('shthkh', 'سهتهكه')).toBe(0);
    expect(tier('shthkh', 'شتهكه')).toBe(0);
  });

  it('an h with nothing to pair with is a ه', () => {
    expect(reading('hq')).toBe('هق');
    expect(reading('qh')).toBe('قه');
  });
});

describe('case: d D, z Z, s S, t T, h H differ; every other letter ignores it', () => {
  it.each([
    ['d', 'D', 'د', 'ض'],
    ['z', 'Z', 'ز', 'ظ'],
    ['s', 'S', 'س', 'ص'],
    ['t', 'T', 'ت', 'ط'],
    ['h', 'H', 'ه', 'ح'],
  ])('%s is %s and %s is %s, never the other', (lower, upper, lowerAr, upperAr) => {
    const lo = `${lower}bq`;
    const up = `${upper}bq`;
    expect(tier(lo, `${lowerAr}بق`)).toBe(0);
    // Lowercase reaches the emphatic letter only as a close match (below).
    expect(tier(lo, `${upperAr}بق`)).toBe(4);
    expect(tier(up, `${upperAr}بق`)).toBe(0);
    expect(tier(up, `${lowerAr}بق`)).toBeNull();
  });

  it.each(['a', 'b', 'j', 'r', 'w', 'f', 'q', 'k', 'l', 'm', 'n', 'y', 'e', 'v', 'x', 'g'])(
    '%s and its capital read the same',
    (c) => {
      expect(reading(`${c}b`)).toBe(reading(`${c.toUpperCase()}B`));
    },
  );

  it('the whole query in capitals is not folded to lower case', () => {
    expect(reading('DAD')).toBe('ضاض');
  });

  // Most learners type in lower case: a lowercase d z s t h also finds its emphatic letter, but
  // only as a close match (the lowest tier), so the right case still ranks first and `d` never
  // outranks د with ض. A capital stays strict: D is never د.
  // A word-final a is most often a ة in everyday transliteration (sifa, jumla, kalima): the role
  // صفة (id role/naat) had no other Latin route, and `sifa` read as صفا found nothing.
  it('a word-final a may be a ة', () => {
    expect(tier('Sifa', 'صفة')).toBe(0);
    expect(tier('jumla', 'جملة')).toBe(0);
    expect(tier('jumla fi3liyya', 'جملة فعلية')).toBe(0);
    expect(tier('sifa', 'صفة')).not.toBeNull();
    // Still the ا where it is one.
    expect(tier('huda', 'هدى')).toBe(0);
    expect(tier('mbtda', 'مبتدأ')).toBe(0);
  });

  it('a lowercase d z s t h finds its emphatic letter, only at the close tier', () => {
    expect(tier('mawsoof', 'موصوف')).toBe(4);
    expect(tier('mawsuf', 'موصوف')).toBe(4);
    expect(tier('sahib', 'صاحب')).toBe(4);
    expect(tier('mudaf', 'مضاف')).toBe(4);
    expect(tier('zarf', 'ظرف')).toBe(4);
    expect(tier('talab', 'طلب')).toBe(4);
    // The right case is still exact.
    expect(tier('mwSwf', 'موصوف')).toBe(0);
    expect(tier('mwswf', 'موصوف')).toBe(4);
    expect(tier('zrf', 'زرف')).toBe(0);
    // A capital never finds the plain letter.
    expect(tier('Sbq', 'سبق')).toBeNull();
    expect(tier('Hrf', 'هرف')).toBeNull();
  });
});

describe('a finds every alif and hamza; h and t find ة; y and a find ى', () => {
  it.each([
    ['ا', 'alif'],
    ['أ', 'alif with hamza above'],
    ['إ', 'alif with hamza below'],
    ['آ', 'alif madda'],
    ['ٱ', 'alif wasla'],
    ['ء', 'hamza'],
    ['ؤ', 'hamza on waw'],
    ['ئ', 'hamza on yeh'],
    ['ى', 'alif maqsura'],
  ])('a finds %s (%s)', (letter) => {
    expect(tier('bar', `ب${letter}ر`)).toBe(0);
  });

  it('a does not find an ordinary consonant', () => {
    expect(tier('bar', 'بنر')).toBeNull();
    expect(tier('bar', 'بهر')).toBeNull();
  });

  it('h and t both find ة, and each still finds its own letter', () => {
    expect(tier('jmlh', 'جملة')).toBe(0);
    expect(tier('jmlt', 'جملة')).toBe(0);
    expect(tier('jmlh', 'جمله')).toBe(0);
    expect(tier('jmlt', 'جملت')).toBe(0);
    // ... and ة is only a ه or a ت: other letters do not stand for it
    expect(tier('jmlk', 'جملة')).toBeNull();
  });

  it('y and a find ى at the end of a word (alif maqsura)', () => {
    expect(tier('hdy', 'هدى')).toBe(0);
    expect(tier('hda', 'هدى')).toBe(0);
    expect(tier('mstshfy', 'مستشفى')).toBe(0);
    expect(tier('mstshfa', 'مستشفى')).toBe(0);
  });

  it('y finds ئ and w finds ؤ, the carriers of a hamza', () => {
    expect(tier('rays', 'رئيس')).toBe(0); // ر + a (ئ) + y (ي) + س
    expect(tier('swal', 'سؤال')).toBe(0);
    // without the a, the carrier is a free letter between the consonants: close, not exact
    expect(tier('rys', 'رئيس')).toBe(4);
  });

  it('ignores tashkeel and tatweel in the label', () => {
    expect(tier('fa3l', 'فَاعِل')).toBe(0);
    expect(tier('fa3l', 'فــاعل')).toBe(0);
    expect(tier('mbtda', 'مُبْتَدَأٌ')).toBe(0);
  });

  it('tashkeel does not split a word: the word tiers see the same words as without it', () => {
    expect(tier('fa3y', 'مَفَاعِيلُ')).toBe(3); // inside one word
    expect(tier('fa3', 'نَائِبُ فَاعِلٍ')).toBe(2); // the start of a later word
    expect(tier('taalluq', 'جُمْلَةُ الْقَسَمِ')).toBeNull(); // still not across two
  });

  it('ignores shadda: a doubled letter counts once, in the query and in the label', () => {
    expect(tier('jr', 'جَرّ')).toBe(0);
    expect(tier('jrr', 'جَرّ')).toBe(0);
    expect(tier('tb3', 'تتبع')).toBe(0); // two ت written out
    expect(tier('ttb3', 'تتبع')).toBe(0);
  });

  it('never merges a letter across the space between two words', () => {
    // اسم مشتق must not become اسمشتق ("ism sh")
    expect(tier('ism sh', 'اسم مشتق')).toBeNull();
    expect(tier('ism sh', 'اسم شرط')).toBe(1);
  });
});

describe('vowels: what a learner who types i, o and u gets', () => {
  it('i, o and u are short vowels: unwritten, or a long و / ي. They find either, or neither', () => {
    expect(tier('nur', 'نور')).toBe(0);
    expect(tier('nur', 'نر')).toBe(0);
    expect(tier('suq', 'سوق')).toBe(0);
    expect(tier('kitab', 'كتاب')).toBe(0);
    expect(tier('kutub', 'كتب')).toBe(0);
    expect(tier('sin', 'سين')).toBe(0);
  });

  it('opening a word, i o u are a hamza-alif', () => {
    expect(tier('ibn', 'ابن')).toBe(0);
    expect(tier('ibn', 'إبن')).toBe(0);
    expect(tier('ism', 'اسم')).toBe(0);
    expect(tier('umm', 'أم')).toBe(0);
    expect(reading('ibn')).toBe('ابن');
    // ... in a later word too
    expect(reading('mDaf ilyh')).toBe('مضاف اليه');
    expect(reading('mudaf_ilayh')).toBe('مداف الايه'); // d is د: the scheme wants D for ض
  });

  it('a is the scheme’s ا, written; leave it out and the consonants still find the word', () => {
    expect(tier('mbtda', 'مبتدأ')).toBe(0);
    expect(tier('mbtd', 'مبتدأ')).toBe(1); // the start of the word
    expect(tier('fa3l', 'فاعل')).toBe(0);
    expect(tier('f3l', 'فاعل')).toBe(4); // close: three consonants, ا free between them
  });

  it('close: the consonants in order, ا و ي and the hamza carriers free between them', () => {
    expect(tier('mf3l', 'مفعول به')).toBe(4); // the و of مفعول is not typed
    expect(tier('mf3wl', 'مفعول به')).toBe(1); // typed: the start of the label
    expect(tier('kataba', 'كتب')).toBe(4);
    expect(tier('maktab', 'مكتب')).toBe(4);
    expect(tier('bayt', 'بيت')).toBe(4);
    expect(tier('mubtada', 'مبتدأ')).toBe(4);
    expect(tier('khabar', 'خبر')).toBe(4);
    expect(tier('madrasa', 'مدرسة')).toBe(4);
  });

  it('close needs three consonants, and the label must open with them', () => {
    expect(tier('bt', 'بيت')).toBeNull(); // two: too little to go on
    expect(tier('bayt', 'ابن بيت')).toBeNull(); // not at the start of the label
    expect(tier('ktb', 'مكتب')).toBeNull();
  });
});

describe('a word-final a: a short vowel as often as a written ا', () => {
  it('may be left out: huwa is هو, hiya هي, anta أنت, kataba كتب', () => {
    expect(tier('huwa', 'هو')).toBe(0);
    expect(tier('hiya', 'هي')).toBe(0);
    expect(tier('anta', 'أنت')).toBe(0);
    expect(tier('kana', 'كان')).toBe(0); // the a inside is written, the last is not
    expect(tier('mbtd', 'مبتدأ')).toBe(1);
    expect(tier('kataba', 'كتب')).toBe(4); // two a's inside are written, so only close
  });

  it('may still be written: what matched before matches as before', () => {
    expect(tier('ana', 'أنا')).toBe(0);
    expect(tier('mbtda', 'مبتدأ')).toBe(0);
    expect(tier('hda', 'هدى')).toBe(0);
    expect(tier('jzaa', 'جزاء')).toBe(0);
    expect(tier('ala', 'الأمر')).toBe(1); // ا ل ا: three letters, a prefix
    expect(tier('khbra', 'مخبراء')).toBe(3);
  });

  it('the reading still shows it, and it still counts toward the letters shown', () => {
    expect(reading('huwa')).toBe('هوا');
    expect(latinQuery('khbra')?.letters).toBe(4);
  });

  it('is no evidence when it is absent: ila is not ال with a spare a', () => {
    // Left out, ila is two letters (ا ل), which may only be a whole label: they must not open
    // المحل, the way `al` must not (docs/latin-search.md). Written, it is three and may.
    expect(tier('ila', 'المحل')).toBeNull();
    expect(tier('ila', 'الأمر')).toBe(1);
    expect(tier('lata', 'ومعمولاته')).toBeNull(); // لات inside a word needs four letters
    expect(tier('ishara', 'إشارة')).toBe(0); // a final a may be the ة (2026-12-17)
    expect(tier('ishar', 'إشارة')).toBe(1);
  });

  it('a word-final a means the last of each word, not of the query', () => {
    expect(tier('huwa hiya', 'هو هي')).toBe(0);
    expect(tier('huwa hiya', 'هوا هيا')).toBe(0);
    expect(tier('huwa hy', 'هو هي')).toBe(0);
  });

  it('jumla finds what opens with جمل and جملة itself, as jmlh and jmlt do', () => {
    expect(tier('jumla', 'جملة اسمية')).toBe(1);
    expect(tier('jumla', 'جملة')).toBe(0); // a final a may be the ة (2026-12-17)
    expect(tier('jmlh', 'جملة')).toBe(0);
  });
});

describe('a hamza beside its vowel: two letters typed as one key', () => {
  it('aa, yy and ww may be two different letters of the class: ا and ئ, ا and ء, ؤ and و', () => {
    expect(tier('naab', 'نائب')).toBe(0); // ا + ئ
    expect(tier('naab fa3l', 'نائب فاعل')).toBe(0);
    expect(tier('jzaa', 'جزاء')).toBe(0); // ا + ء
    expect(tier('ndaa', 'نداء')).toBe(0);
    expect(tier('mwwl', 'مؤول')).toBe(0); // ؤ + و
    expect(tier('jyyt', 'جيئة')).toBe(0); // ي + ئ, ة as t
  });

  it('a doubled key is still one letter too: shadda, and the long vowel of kitaab', () => {
    expect(tier('kitaab', 'كتاب')).toBe(0);
    expect(tier('jrr', 'جَرّ')).toBe(0);
    expect(tier('fa3l', 'فاعل')).toBe(0);
  });

  it('a doubled consonant is one letter when matching exactly: both sides fold it', () => {
    expect(tier('jmm', 'جمم')).toBe(0); // a label written twice folds, as a shadda does
    expect(tier('jm', 'جمم')).toBe(0);
    expect(tier('kttb', 'كتب')).toBe(0);
    // ... and two letters only when a vowel stood between them: the close match, never above
    expect(tier('kttb', 'كتاتب')).toBe(4);
  });

  it('i and u may sit on their hamza: naib is نائب, sual is سؤال, masuul is close', () => {
    expect(tier('naib', 'نائب')).toBe(0);
    expect(tier('sual', 'سؤال')).toBe(0);
    expect(tier('masuul', 'مسؤول')).toBe(4); // ؤ + و: one u typed, so close
    expect(tier('rais', 'رئيس')).toBe(0);
  });
});

describe('close: the letters of a vowel between what is typed', () => {
  it('between the two keys of a split digraph: dh is د + ه with ا between, as in أداة', () => {
    expect(tier('dh $rT', 'أداة شرط')).toBe(4);
    expect(tier('jmlh btdh', 'جملة ابتدائية')).toBe(4);
    expect(tier('7rf tsh', 'حرف تسوية')).toBe(4);
    expect(tier('jmlh 3trDh', 'جملة اعتراضية')).toBe(4);
  });

  it('but not without three consonants, and a digraph still counts as one', () => {
    expect(tier('7kh', 'حكاية')).toBeNull(); // ح and kh: two
    expect(tier('7kh', 'حكاية')).toBeNull();
    expect(tier('7khl', 'حكايهل')).toBe(4); // a third consonant: ح, then ك ا ي ه (kh), then ل
  });

  it('between a doubled consonant typed once: ll is ل and ل with ا و left out, as in الأول', () => {
    expect(tier('ljz ll mn l3dd lmrkb', 'الجزء الأول من العدد المركب')).toBe(4);
    expect(tier('lmxSS blmd7 l*m', 'المخصوص بالمدح أو الذم')).toBe(4);
  });

  it('a doubled consonant is also one letter in a close match', () => {
    expect(tier('kttb', 'كتابا')).toBe(4); // ك ت ب, one ت
  });
});

describe('what a reading may claim: the fewer letters, the stricter the tier', () => {
  it('any length may be a whole label', () => {
    expect(tier('hw', 'هو')).toBe(0);
    expect(tier('hy', 'هي')).toBe(0);
    expect(tier('hu', 'هو')).toBe(0); // u is a و that may be written
    expect(tier('ana', 'أنا')).toBe(0);
  });

  it('two letters do not open a label or a word', () => {
    expect(tier('al', 'الأمر')).toBeNull();
    expect(tier('as', 'اسم كان')).toBeNull();
    expect(tier('fa', 'فاعل')).toBeNull();
    expect(tier('ala', 'الأمر')).toBe(1);
    expect(tier('fa3', 'فاعل')).toBe(1);
  });

  it('three letters open a label (1) or a later word (2), but do not match inside one', () => {
    expect(tier('fa3', 'نائب فاعل')).toBe(2);
    expect(tier('fa3', 'مفاعيل')).toBeNull();
    expect(tier('hal', 'جملة الطلب')).toBeNull(); // ة + ال across a join
  });

  it('four letters may match inside a word (3), and never across the space of a label', () => {
    expect(tier('fa3y', 'مفاعيل')).toBe(3);
    expect(tier('taalluq', 'جملة القسم')).toBeNull();
    expect(tier('lt alq', 'جملة القسم')).toBe(3); // a query of two words may span two
  });

  it('exact beats prefix beats word-prefix beats substring beats close', () => {
    const t = (label: string) => tier('khbr', label);
    expect(t('خبر')).toBe(0);
    expect(t('خبر كان')).toBe(1);
    expect(t('اسم خبر')).toBe(2);
    expect(latinQuery('khbra')?.letters).toBe(4);
    expect(tier('khbra', 'مخبراء')).toBe(3);
    expect(tier('khabr', 'خبر')).toBe(4);
  });

  it('reports the label’s length, for ranking ties', () => {
    expect(latinQuery('khbr')?.match('خبر')?.len).toBe(3);
    expect(latinQuery('khbr')?.match('خبر كان')?.len).toBe(6);
  });
});

describe('what is not a transliteration', () => {
  it.each([
    ['English with a letter outside the scheme', 'subject'],
    ['a letter outside the scheme, p', 'type'],
    ['no Latin letter: Arabic', 'مبتدأ'],
    ['nothing', ''],
    ['spaces', '   '],
    ['a number', '12'],
    ['3 alone is a number, not ع', '3'],
    ['7 alone', '7'],
    ['a symbol alone', '$'],
    ['a digit outside the scheme', 'fa2l'],
    ['accented letters (the Latin search folds them)', 'ḥarf'],
    ['a letter of another script', 'фа3л'],
  ])('%s: %s', (_why, q) => {
    expect(latinQuery(q)).toBeNull();
    expect(arabicReading(q)).toBeNull();
  });

  it('too long a query is not read (a bound, not a guess)', () => {
    expect(latinQuery('fa3l'.repeat(20))).toBeNull();
    expect(latinQuery('a'.repeat(65))).toBeNull();
    // Even a short spelling is bounded at 40 letters after folding digraphs and doubles.
    expect(latinQuery('kb'.repeat(20))?.letters).toBe(40);
    expect(latinQuery(`${'kb'.repeat(20)}t`)).toBeNull();
  });

  it('3 and 7 next to a letter are letters', () => {
    expect(reading('3a')).toBe('عا');
    expect(reading('a7')).toBe('اح');
  });
});

describe('separators and mixed queries', () => {
  it('apostrophes are dropped inside a word; spaces, underscores and punctuation end it', () => {
    expect(reading("fa'l")).toBe('فال');
    expect(reading('fa3l!')).toBe('فاعل');
    expect(reading('mf3wl bh')).toBe('مفعول به');
    expect(reading('mf3wl_bh')).toBe('مفعول به');
    expect(reading('mf3wl-bh')).toBe('مفعول به');
    expect(reading('  fa3l  ')).toBe('فاعل');
  });

  it('several words match as one, spaces ignored, like the Latin search', () => {
    expect(tier('mf3wl bh', 'مفعول به')).toBe(0);
    expect(tier('mf3wlbh', 'مفعول به')).toBe(0);
    expect(tier('mDaf ilyh', 'مضاف إليه')).toBe(0);
  });

  it('Arabic and Latin in one query: each letter is read in its own script', () => {
    expect(reading('مضاف ilyh')).toBe('مضاف اليه');
    expect(tier('مضاف ilyh', 'مضاف إليه')).toBe(0);
    expect(tier('fa3l مرفوع', 'فاعل مرفوع')).toBe(0);
    expect(tier('fa3l مرفوع', 'فاعل منصوب')).toBeNull();
    // Arabic letters keep the registry's folds: أ إ آ ٱ → ا, ة ~ ه, ى ~ ي
    expect(tier('مبتدا khbr', 'مبتدأ خبر')).toBe(0);
    expect(tier('مبتدأ khbr', 'مبتدأ خبر')).toBe(0);
    expect(tier('جمله mfd', 'جملة مفيدة')).toBe(4); // the ي of مفيدة is not typed: close
    expect(tier('مبتدأ khbr', 'مبتدأ وخبر')).toBe(4); // the و between the two words is free
  });

  it('a mixed query finds the bare carrier of a typed hamza', () => {
    expect(tier('mؤمن', 'مؤمن')).toBe(0);
    expect(tier('mؤمن', 'مومن')).toBe(0);
    expect(tier('bئر', 'بير')).toBe(0);
  });

  it('tashkeel typed in the query is ignored', () => {
    expect(reading('فَاعِل f3l')).toBe('فاعل فعل');
  });

  it('does not crash on odd input', () => {
    const odd = [
      '😀',
      'fa3l😀',
      '‏fa3l‏', // right-to-left marks
      'f‍a3l', // zero-width joiner
      '\u0000a',
      '\ud800a', // a lone surrogate
      'áb', // combining accent
      '١٢٣a',
      '((()))a',
      '\\ [ ] ^ $ . | ? * + ( ) { } a', // everything a regular expression reads
      "a'''b",
      'a_-_b',
    ];
    for (const q of odd) {
      expect(() => latinQuery(q)?.match('فاعل')).not.toThrow();
      expect(() => arabicReading(q)).not.toThrow();
    }
  });

  it('nothing typed can be read as a pattern', () => {
    // `*` is ذ, `$` is ش: they are keys, not wildcards
    expect(tier('a*b', 'اذب')).toBe(0);
    expect(tier('a$b', 'اشب')).toBe(0);
    expect(tier('a*b', 'اكب')).toBeNull();
  });
});

describe('matchers', () => {
  it('some(): any of the texts', () => {
    const q = latinQuery('fa3l');
    expect(q?.some(['خبر', 'فاعل'])).toBe(true);
    expect(q?.some(['خبر', 'مبتدأ'])).toBe(false);
    expect(q?.some([])).toBe(false);
  });

  it('arabicReading: the reading to show, when it is worth showing', () => {
    expect(arabicReading('mbtda')).toBe('مبتدا');
    expect(arabicReading('mDaf ilyh')).toBe('مضاف اليه');
    expect(arabicReading('fa3')).toBe('فاع');
    expect(arabicReading('b')).toBeNull(); // one letter says nothing
    expect(arabicReading('bb')).toBeNull(); // bb is ب
    expect(arabicReading('hw')).toBeNull(); // two letters can only be a whole label
    expect(arabicReading('noun')).toBeNull(); // نن: u is only a vowel
    expect(arabicReading('subject')).toBeNull();
  });

  it('is cached and stable: the same query gives the same answers', () => {
    expect(latinQuery('fa3l')).toBe(latinQuery('fa3l'));
    expect(latinQuery('subject')).toBeNull();
    expect(latinQuery('subject')).toBeNull();
    for (let i = 0; i < 40; i++) latinQuery(`fa3l${'b'.repeat(i + 1)}`);
    expect(latinQuery('fa3l')?.match('فاعل')?.tier).toBe(0);
  });

  it('keeps prefix ranks and lengths stable across a large list and a repeated search', () => {
    const q = latinQuery('fa3l');
    const before = q?.match('فاعل');
    const labels = Array.from({ length: 4100 }, (_, i) => `فاعل ${i}`);
    expect(
      labels.every((label) => {
        const match = q?.match(label);
        return match?.tier === 1 && match.len === label.length - 1;
      }),
    ).toBe(true);
    expect(q?.match('فاعل')).toEqual(before);
  });

  it('an empty label matches nothing', () => {
    expect(latinQuery('fa3l')?.match('')).toBeNull();
    expect(latinQuery('fa3l')?.match('  (  )  ')).toBeNull();
  });
});

describe('robustness: matching cannot be made to hang', () => {
  // A regular expression with a vowel gap between its letters backtracked for minutes on this
  // (alternating w and y against a long run of و and ي). The automaton is linear.
  it('a crafted query against a crafted label returns at once', () => {
    const label = `${'وي'.repeat(140)}ك`;
    const started = performance.now();
    for (const q of [`${'wy'.repeat(19)}k`, `${'wy'.repeat(19)}z`, `${'wk'.repeat(19)}z`]) {
      latinQuery(q)?.match(label);
    }
    expect(performance.now() - started).toBeLessThan(500);
  });

  it('a huge label or query is bounded: only the start of a label counts, a long query has no reading', () => {
    const started = performance.now();
    const huge = `فاعل ${'خ'.repeat(1_000_000)}`;
    expect(latinQuery('fa3l')?.match(huge)?.tier).toBe(1); // the start of the label
    expect(latinQuery('fa3l')?.match(huge)?.len).toBeLessThanOrEqual(300);
    expect(latinQuery('fa3l'.repeat(1_000_000))).toBeNull();
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('a long run of optional vowels is no harder', () => {
    const started = performance.now();
    latinQuery(`k${'iu'.repeat(19)}z`)?.match(`ك${'وي'.repeat(140)}`);
    expect(performance.now() - started).toBeLessThan(500);
  });
});
