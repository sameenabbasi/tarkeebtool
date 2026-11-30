/**
 * Thirty sentences of *Solving Tarkeeb* (src/solving_tarkeeb), chapter one (pp. 15–45), with the
 * tarkīb the book gives for each, written out for `build`. Classes and roles are the book's; its
 * ṣarf (word forms, ابواب, voice) is not recorded. Where the book's analysis needs a choice the
 * book leaves open, or the app words or checks something differently, the item says so in
 * `notes`, `advisories` or `gaps`.
 *
 * Left out, same structure as one here: القناعة مفتاح الراحة and الصبر مفتاح الفرج (p. 22, "the
 * same as the previous one"), آفة العلم النسيان, الجهل موت الأحياء, العجب آفة اللب, الحرص مفتاح
 * الذل, القرض مقراض المحبة, الدنيا مزرعة الآخرة, الإنسان عبد الإحسان (pp. 17–35: a مبتدأ and an
 * iḍāfa, as in أول الناس أول ناس).
 */
import { type GroupSpec, g, gf, hidden, inside, omitted, type RelSpec, w } from './build.ts';

export interface Sentence {
  id: string;
  pages: string;
  /** As printed; `|` marks where the book cuts a written word into parts. */
  text: string;
  tree: GroupSpec;
  /** Links a learner draws that the book leaves unsaid (the رابط of a خبر clause, the عائد). */
  relations?: RelSpec[];
  /** Advisories the finished analysis still shows, each with why. Every other one fails. */
  advisories?: { rule: string; why: string }[];
  /** Lines of the book's tarkīb the narrative must say (matched like test/corpus). */
  cites: string[];
  /** Lines of the book's tarkīb the narrative does not say yet, with the reason. */
  gaps?: { cite: string; why: string }[];
  notes?: string[];
}

const raabit = (from: string, to: string): RelSpec => ['rel/raabit', from, to];
const aid = (from: string, to: string): RelSpec => ['rel/aid', from, to];

export const sentences: Sentence[] = [
  {
    id: 'al-babu-al-awwal',
    pages: '15–16',
    text: 'اَلْبَابُ الْاَوَّلُ فِيْ الْاَمْثَالِ وَ|الْمَوَاعِظِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      g('murakkab_tawsifi', 'mubtada', w('اَلْبَابُ', 'ism', 'manut'), w('الْاَوَّلُ', 'sifa', 'naat')),
      g(
        'ism_amil',
        'khabar',
        omitted('ثَابِتٌ', 'ism_fail', 'amil_wasf', 'فِيْ'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('فِيْ', 'harf_jarr', 'harf_jarr'),
          g(
            'murakkab_atfi',
            'majrur',
            w('الْاَمْثَالِ', 'ism', 'matuf_alayh'),
            w('وَ', 'harf_atf', 'harf_atf'),
            w('الْمَوَاعِظِ', 'ism', 'matuf'),
          ),
        ),
      ),
    ),
    cites: [
      'The جَرٌّ (Preposition) along with its مَجْرُوْرٌ (Genitive) join up to become مُتَعَلِّقٌ (Connected) with “ثَابِتٌ” (Established) or “كَائِنٌ” (Existing; being), which is مَحْذُوْفٌ (Omitted).',
      '“ثَابِتٌ” / “كَائِنٌ” along with its مُتَعَلِّقٌ (Connection) join up to become the خَبَرٌ (Predicate) of the مُبْتَدَأٌ (Subject).',
    ],
    gaps: [
      {
        cite: 'The مَوْصُوْفٌ (اَلْبَابُ) along with its صِفَةٌ (اَلْاَوَّلُ) join up to become the مُبْتَدَأٌ (Subject).',
        why: 'The book puts the word itself in brackets after its label; we put the English gloss there.',
      },
    ],
    notes: [
      'The book names the elided word ثَابِتٌ or كَائِنٌ; an implicit node holds one text, so ثَابِتٌ is recorded.',
    ],
  },
  {
    id: 'awwalu-an-nas',
    pages: '16–17',
    text: 'أَوَّلُ النَّاسِ أَوَّلُ نَاسٍ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      g('murakkab_idafi', 'mubtada', w('أَوَّلُ', 'ism', 'mudaf'), w('النَّاسِ', 'ism', 'mudaf_ilayh')),
      g('murakkab_idafi', 'khabar', w('أَوَّلُ', 'ism', 'mudaf'), w('نَاسٍ', 'ism_fail', 'mudaf_ilayh')),
    ),
    cites: [
      'مُضَافٌ (Possession) and مُضَافٌ إِلَيْهِ (Possessor) join up to become the مُبْتَدَأٌ (Subject).',
      'The مُضَافٌ (Possession) and its مُضَافٌ إِلَيْهِ (Possessor) join up to become the خَبَرٌ (Predicate) of the مُبْتَدَأٌ (Subject).',
    ],
    gaps: [
      {
        cite: 'نَاسٍ = Word-form of إِسْمُ الْفَاعِلِ, and is the مُضَافٌ إِلَيْهِ (Possessor).',
        why: 'A derived noun’s class is said («Word form of …») only when it governs (an اسم عامل); otherwise its line gives the role alone, though the class is recorded.',
      },
    ],
  },
  {
    id: 'an-nasu-adaun',
    pages: '18–19',
    text: 'اَلنَّاسُ أَعْدَاءٌ لِ|مَا جَهِلُوْا',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلنَّاسُ', 'ism', 'mubtada'),
      g(
        'ism_amil',
        'khabar',
        w('أَعْدَاءٌ', 'sifa', 'amil_wasf'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('لِ', 'harf_jarr', 'harf_jarr'),
          g(
            'mawsul_sila',
            'majrur',
            w('مَا', 'ism_mawsul', 'mawsul'),
            g(
              'jumla_fiiliyya',
              'sila',
              w('جَهِلُوْا', 'fiil_madi', 'fiil'),
              inside('هُمْ', 'fail', 'جَهِلُوْا'),
            ),
          ),
        ),
      ),
    ),
    advisories: [
      {
        rule: 'role/sila#requires[0]',
        why: 'The book leaves the عائد of the صلة unsaid (جَهِلُوْهُ: an elided object pronoun); the registry asks for one. A learner adds an elided هُ or overrides.',
      },
    ],
    cites: [
      'The ضَمِيْرٌ (Pronoun) inside it, which is “هُمْ”, is the فَاعِلٌ (Doer).',
      'The مَوْصُوْلٌ (Relative Pronoun) and its صِلَةٌ (Link) join up to become the مَجْرُوْرٌ (Genitive) of the جَرٌّ (Preposition, which was “لِ”).',
      '“أَعْدَاءٌ” along with its مُتَعَلِّقٌ (Connection) join up to become the خَبَرٌ (Predicate).',
    ],
  },
  {
    id: 'al-aqilu-takfihi',
    pages: '19',
    text: 'اَلْعَاقِلُ تَكْفِيْ|هِ الْإِشَارَةُ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلْعَاقِلُ', 'sifa', 'mubtada'),
      g(
        'jumla_fiiliyya',
        'khabar',
        w('تَكْفِيْ', 'fiil_mudari', 'fiil'),
        w('هِ', 'damir_muttasil', 'maful_bih'),
        w('الْإِشَارَةُ', 'ism', 'fail'),
      ),
    ),
    relations: [raabit('هِ', 'اَلْعَاقِلُ')],
    cites: [
      'هِ = مَفْعُوْلٌ بِهِ (Object).',
      'The مُبْتَدَأٌ (Subject) and خَبَرٌ (Predicate) join up to become a جُمْلَةٌ إِسْمِيَّةٌ خَبَرِيَّةٌ (Nominal Clause).',
    ],
    gaps: [
      {
        cite: 'The فِعْلٌ (Verb), along with its فَاعِلٌ (Doer) and مَفْعُوْلٌ بِهِ (Object) join up to become a جُمْلَةٌ فِعْلِيَّةٌ (Verbal Clause), which in turn becomes the خَبَرٌ (Predicate).',
        why: 'The book names a verb’s فاعل before its مفعول به; we name the parts in reading order, and here the object comes first.',
      },
    ],
  },
  {
    id: 'idha-tamma-al-aql',
    pages: '20–21',
    text: 'إِذَا تَمَّ الْعَقْلُ نَقَصَ الْكَلَامُ',
    tree: g(
      'jumla_shartiyya',
      undefined,
      w('إِذَا', 'harf_shart', 'adat_shart'),
      g('jumla_fiiliyya', 'jumlat_shart', w('تَمَّ', 'fiil_madi', 'fiil'), w('الْعَقْلُ', 'ism', 'fail')),
      g('jumla_fiiliyya', 'jawab_shart', w('نَقَصَ', 'fiil_madi', 'fiil'), w('الْكَلَامُ', 'ism', 'fail')),
    ),
    cites: [
      'فِعْلٌ (Verb) and فَاعِلٌ (Doer) join up to become a جُمْلَةٌ فِعْلِيَّةٌ (Verbal Clause), which in turn becomes the شَرْطٌ (Condition).',
      'The فِعْلٌ (Verb) along with its فَاعِلٌ (Doer) join up to become a جُمْلَةٌ فِعْلِيَّةٌ (Verbal Clause), which in turn becomes the جَزَاءٌ (Result).',
      'The شَرْطٌ (Condition) along with its جَزَاءٌ (Result) join up to become a جُمْلَةٌ شَرْطِيَّةٌ جَزَائِيَّةٌ (Conditional Clause).',
    ],
    gaps: [
      {
        cite: 'إِذَا = حَرْفُ الشَّرْطِ (Particle of Condition).',
        why: 'The book calls the tool حرف الشرط; the role is labelled أداة شرط, with no tarkīb-school name.',
      },
    ],
  },
  {
    id: 'al-adabu-junnatun',
    pages: '21',
    text: 'اَلْأَدَبُ جُنَّةٌ لِ|لنَّاسِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلْأَدَبُ', 'ism', 'mubtada'),
      g(
        'ism_amil',
        'khabar',
        w('جُنَّةٌ', 'sifa', 'amil_wasf'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('لِ', 'harf_jarr', 'harf_jarr'),
          w('لنَّاسِ', 'ism', 'majrur', { restored: 'النَّاسِ' }),
        ),
      ),
    ),
    cites: [
      'النَّاسِ = مَجْرُوْرٌ (Genitive).',
      'The جَرٌّ (Preposition) along with its مَجْرُوْرٌ (Genitive) join up to become مُتَعَلِّقٌ (Connected) with “جُنَّةٌ”.',
      '“جُنَّةٌ” along with its مُتَعَلِّقٌ (Connection) becomes the خَبَرٌ (Predicate).',
    ],
  },
  {
    id: 'an-naqdu-khayrun',
    pages: '23',
    text: 'اَلنَّقْدُ خَيْرٌ مِنَ النَّسِيْئَةِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلنَّقْدُ', 'ism', 'mubtada'),
      g(
        'ism_amil',
        'khabar',
        w('خَيْرٌ', 'sifa', 'amil_wasf'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('مِنَ', 'harf_jarr', 'harf_jarr'),
          w('النَّسِيْئَةِ', 'ism', 'majrur'),
        ),
      ),
    ),
    cites: [
      'The جَرٌّ (Preposition) along with its مَجْرُوْرٌ (Genitive) join up to become مُتَعَلِّقٌ (Connected) with “خَيْرٌ”.',
      '“خَيْرٌ” along with its مُتَعَلِّقٌ (Connection) join up to become the خَبَرٌ (Predicate).',
    ],
  },
  {
    id: 'al-jahilu-yarda',
    pages: '23–24',
    text: 'اَلْجَاهِلُ يَرْضَى عَنْ نَفْسِ|هِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلْجَاهِلُ', 'ism', 'mubtada'),
      g(
        'jumla_fiiliyya',
        'khabar',
        w('يَرْضَى', 'fiil_mudari', 'fiil'),
        hidden('هُوَ', 'fail', 'يَرْضَى'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('عَنْ', 'harf_jarr', 'harf_jarr'),
          g(
            'murakkab_idafi',
            'majrur',
            w('نَفْسِ', 'ism', 'mudaf'),
            w('هِ', 'damir_muttasil', 'mudaf_ilayh'),
          ),
        ),
      ),
    ),
    relations: [raabit('هُوَ', 'اَلْجَاهِلُ')],
    cites: [
      'The ضَمِيْرٌ (Pronoun) inside it, which is “هُوَ”, is the فَاعِلٌ (Doer).',
      'مُضَافٌ (Possession) and مُضَافٌ إِلَيْهِ (Possessor) join up to become the مَجْرُوْرٌ (Genitive) of the جَرٌّ (Preposition, which is “عَنْ”).',
      'The فِعْلٌ (Verb), along with its فَاعِلٌ (Doer) and مُتَعَلِّقٌ (Connection) join up to become a جُمْلَةٌ فِعْلِيَّةٌ (Verbal Clause), which in turn becomes the خَبَرٌ (Predicate).',
    ],
  },
  {
    id: 'as-saidu-man-wuiza',
    pages: '24–25',
    text: 'السَّعِيْدُ مَنْ وُعِظَ بِ|غَيْرِ|هِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('السَّعِيْدُ', 'ism', 'mubtada'),
      g(
        'mawsul_sila',
        'khabar',
        w('مَنْ', 'ism_mawsul', 'mawsul'),
        g(
          'jumla_fiiliyya',
          'sila',
          w('وُعِظَ', 'fiil_madi', 'fiil'),
          hidden('هُوَ', 'naib_fail', 'وُعِظَ'),
          g(
            'jar_majrur',
            'mutaalliq',
            w('بِ', 'harf_jarr', 'harf_jarr'),
            g(
              'murakkab_idafi',
              'majrur',
              w('غَيْرِ', 'ism', 'mudaf'),
              w('هِ', 'damir_muttasil', 'mudaf_ilayh'),
            ),
          ),
        ),
      ),
    ),
    relations: [aid('هُوَ', 'مَنْ')],
    cites: [
      'The مَوْصُوْلٌ (which was “مَنْ”) along with its صِلَةٌ (Link) join up to become the خَبَرٌ (Predicate).',
    ],
    gaps: [
      {
        cite: 'The ضَمِيْرٌ (Pronoun) inside it, which is “هُوَ”, is the نَائِبُ الْفَاعِلِ (Substitute Doer).',
        why: 'The book says نائب الفاعل; the role is labelled نائب فاعل.',
      },
    ],
  },
  {
    id: 'an-nasu-bil-libas',
    pages: '25–26',
    text: 'اَلنَّاسُ بِ|اللِّبَاسِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلنَّاسُ', 'ism', 'mubtada'),
      g(
        'jumla_fiiliyya',
        'khabar',
        omitted('يُعْرَفُوْنَ', 'fiil_mudari', 'fiil', 'بِ'),
        inside(null, 'fail', 'يُعْرَفُوْنَ', { side: 'before', ref: 'فاعل يعرفون' }),
        g(
          'jar_majrur',
          'mutaalliq',
          w('بِ', 'harf_jarr', 'harf_jarr'),
          w('اللِّبَاسِ', 'ism', 'majrur'),
        ),
      ),
    ),
    relations: [raabit('فاعل يعرفون', 'اَلنَّاسُ')],
    cites: [
      'The مُبْتَدَأٌ (Subject) and خَبَرٌ (Predicate) join up to become a جُمْلَةٌ إِسْمِيَّةٌ خَبَرِيَّةٌ (Nominal Clause).',
    ],
    gaps: [
      {
        cite: 'يُعْرَفُوْنَ, along with its فَاعِلٌ (Doer) and مُتَعَلِّقٌ (Connection) join up to become a جُمْلَةٌ فِعْلِيَّةٌ (Verbal Clause), which in turn becomes the خَبَرٌ (Predicate).',
        why: 'The book names the elided verb by its word in the join; we say «The فعل (Verb) along with its…» for every verb (as for قال, test/corpus st-p112-luqman).',
      },
    ],
    notes: [
      'The book says only "along with its فاعل": the pronoun inside يُعْرَفُوْنَ is not named, so it has no text (the narrative prints “∅”: pinned below).',
    ],
  },
  {
    id: 'an-nasu-ala-dini',
    pages: '26',
    text: 'اَلنَّاسُ عَلَى دِيْنِ مُلُوْكِ|هِمْ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلنَّاسُ', 'ism', 'mubtada'),
      g(
        'ism_amil',
        'khabar',
        omitted('قَائِمُوْنَ', 'ism_fail', 'amil_wasf', 'عَلَى'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('عَلَى', 'harf_jarr', 'harf_jarr'),
          g(
            'murakkab_idafi',
            'majrur',
            w('دِيْنِ', 'ism', 'mudaf'),
            g(
              'murakkab_idafi',
              'mudaf_ilayh',
              w('مُلُوْكِ', 'ism', 'mudaf'),
              w('هِمْ', 'damir_muttasil', 'mudaf_ilayh'),
            ),
          ),
        ),
      ),
    ),
    cites: ['“قَائِمُوْنَ” along with its مُتَعَلِّقٌ (Connection) join up to become the خَبَرٌ (Predicate).'],
    gaps: [
      {
        cite: 'مُلُوْكِ, which is a مُضَافٌ (Possession), along with its مُضَافٌ إِلَيْهِ (Possessor , which is “هِمْ”), join up to become the مُضَافٌ إِلَيْهِ (Possessor) of “دِيْنِ”.',
        why: 'The book names the inner مضاف by its word; we name it by its label.',
      },
    ],
  },
  {
    id: 'al-amaniyyu-tumi',
    pages: '27–28',
    text: 'اَلْأَمَانِيُّ تُعْمِيْ عُيُوْنَ الْبَصَائِرِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلْأَمَانِيُّ', 'ism', 'mubtada'),
      g(
        'jumla_fiiliyya',
        'khabar',
        w('تُعْمِيْ', 'fiil_mudari', 'fiil'),
        hidden('هِيَ', 'fail', 'تُعْمِيْ'),
        g(
          'murakkab_idafi',
          'maful_bih',
          w('عُيُوْنَ', 'ism', 'mudaf'),
          w('الْبَصَائِرِ', 'ism', 'mudaf_ilayh'),
        ),
      ),
    ),
    relations: [raabit('هِيَ', 'اَلْأَمَانِيُّ')],
    cites: [
      'مُضَافٌ (Possession) and مُضَافٌ إِلَيْهِ (Possessor) join up to become the مَفْعُوْلٌ بِهِ (Object).',
      'فِعْلٌ (Verb), فَاعِلٌ (Doer) and مَفْعُوْلٌ بِهِ (Object) join up to become a جُمْلَةٌ فِعْلِيَّةٌ (Verbal Clause), which in turn becomes the خَبَرٌ (Predicate).',
    ],
    notes: ['The book calls تُعْمِيْ a فعل ماض (a slip, and ṣarf); it is recorded as a مضارع.'],
  },
  {
    id: 'al-hilmu-sajiyyatun',
    pages: '28',
    text: 'اَلْحِلْمُ سَجِيَّةٌ فَاضِلَةٌ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلْحِلْمُ', 'ism', 'mubtada'),
      g('murakkab_tawsifi', 'khabar', w('سَجِيَّةٌ', 'ism', 'manut'), w('فَاضِلَةٌ', 'sifa', 'naat')),
    ),
    cites: ['مَوْصُوْفٌ (Described Noun) and صِفَةٌ (Adjective) join up to become the خَبَرٌ (Predicate).'],
  },
  {
    id: 'al-himyatu-rasu',
    pages: '28–29',
    text: 'اَلْحِمْيَةُ رَأْسُ كُلِّ دَوَاءٍ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلْحِمْيَةُ', 'ism', 'mubtada'),
      g(
        'murakkab_idafi',
        'khabar',
        w('رَأْسُ', 'ism', 'mudaf'),
        g(
          'murakkab_idafi',
          'mudaf_ilayh',
          w('كُلِّ', 'ism', 'mudaf'),
          w('دَوَاءٍ', 'ism', 'mudaf_ilayh'),
        ),
      ),
    ),
    cites: [
      'The مُبْتَدَأٌ (Subject) and خَبَرٌ (Predicate) join up to become a جُمْلَةٌ إِسْمِيَّةٌ خَبَرِيَّةٌ (Nominal Clause).',
    ],
    gaps: [
      {
        cite: 'The مُضَافٌ “كُلِّ” along with its مُضَافٌ إِلَيْهِ (دَوَاءٍ) join up to become the مُضَافٌ إِلَيْهِ (Possessor) of “رَأْسُ”.',
        why: 'The book puts the word itself in brackets after its label; we put the English gloss there.',
      },
    ],
  },
  {
    id: 'al-maru-yaqisu',
    pages: '29–30',
    text: 'اَلْمَرْءُ يَقِيْسُ عَلَى نَفْسِ|هِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلْمَرْءُ', 'ism', 'mubtada'),
      g(
        'jumla_fiiliyya',
        'khabar',
        w('يَقِيْسُ', 'fiil_mudari', 'fiil'),
        hidden('هُوَ', 'fail', 'يَقِيْسُ'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('عَلَى', 'harf_jarr', 'harf_jarr'),
          g(
            'murakkab_idafi',
            'majrur',
            w('نَفْسِ', 'ism', 'mudaf'),
            w('هِ', 'damir_muttasil', 'mudaf_ilayh'),
          ),
        ),
      ),
    ),
    relations: [raabit('هُوَ', 'اَلْمَرْءُ')],
    cites: [
      'مُضَافٌ (Possession) and مُضَافٌ إِلَيْهِ (Possessor) join up to become the مَجْرُوْرٌ (Genitive) of the جَرٌّ (Preposition).',
      '“يَقِيْسُ”, along with its فَاعِلٌ (Doer) and مُتَعَلِّقٌ (Connection) join up to become a جُمْلَةٌ فِعْلِيَّةٌ خَبَرِيَّةٌ (Verbal Clause), which in turn becomes the خَبَرٌ (Predicate).',
    ],
    notes: ['The book calls يَقِيْسُ a فعل ماض (a slip, and ṣarf); it is recorded as a مضارع.'],
  },
  {
    id: 'al-jinsu-yamilu',
    pages: '30',
    text: 'اَلْجِنْسُ يَمِيْلُ إِلَى الْجِنْسِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلْجِنْسُ', 'ism', 'mubtada'),
      g(
        'jumla_fiiliyya',
        'khabar',
        w('يَمِيْلُ', 'fiil_mudari', 'fiil'),
        hidden('هُوَ', 'fail', 'يَمِيْلُ'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('إِلَى', 'harf_jarr', 'harf_jarr'),
          w('الْجِنْسِ', 'ism', 'majrur'),
        ),
      ),
    ),
    relations: [raabit('هُوَ', 'اَلْجِنْسُ')],
    cites: [
      'جَرٌّ (Preposition) and مَجْرُوْرٌ (Genitive) join up to become مُتَعَلِّقٌ (Connected) with “يَمِيْلُ”.',
      '“يَمِيْلُ” along with its فَاعِلٌ (Doer) and مُتَعَلِّقٌ (Connection) join up to become a جُمْلَةٌ فِعْلِيَّةٌ خَبَرِيَّةٌ (Verbal Clause), which in turn becomes the خَبَرٌ (Predicate).',
    ],
  },
  {
    id: 'al-karimu-idha-wada',
    pages: '30–31',
    text: 'اَلْكَرِيْمُ إِذَا وَعَدَ وَفَى',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلْكَرِيْمُ', 'ism', 'mubtada'),
      g(
        'jumla_shartiyya',
        'khabar',
        w('إِذَا', 'harf_shart', 'adat_shart'),
        g(
          'jumla_fiiliyya',
          'jumlat_shart',
          w('وَعَدَ', 'fiil_madi', 'fiil'),
          hidden('هُوَ', 'fail', 'وَعَدَ'),
        ),
        g(
          'jumla_fiiliyya',
          'jawab_shart',
          w('وَفَى', 'fiil_madi', 'fiil'),
          hidden('هُوَ', 'fail', 'وَفَى'),
        ),
      ),
    ),
    relations: [raabit('هُوَ', 'اَلْكَرِيْمُ')],
    cites: [
      'The فِعْلٌ (Verb) along with its فَاعِلٌ (Doer) join up to become a جُمْلَةٌ فِعْلِيَّةٌ (Verbal Clause), whicn in turn becomes the شَرْطٌ (Condition).',
      'The شَرْطٌ (Condition) along with its جَزَاءٌ (Result) join up to become a جُمْلَةٌ شَرْطِيَّةٌ جَزَائِيَّةٌ (Conditional Clause), which in turn becomes the خَبَرٌ (Predicate).',
    ],
  },
  {
    id: 'al-hikmatu-tazidu',
    pages: '31–32',
    text: 'اَلْحِكْمَةُ تَزِيْدُ الشَّرِيْفَ شَرَفًا',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلْحِكْمَةُ', 'ism', 'mubtada'),
      g(
        'jumla_fiiliyya',
        'khabar',
        w('تَزِيْدُ', 'fiil_mudari', 'fiil'),
        hidden('هِيَ', 'fail', 'تَزِيْدُ'),
        g(
          'murakkab_tamyizi',
          'maful_bih',
          w('الشَّرِيْفَ', 'ism', 'mumayyaz'),
          w('شَرَفًا', 'ism', 'tamyiz'),
        ),
      ),
    ),
    relations: [raabit('هِيَ', 'اَلْحِكْمَةُ')],
    cites: [
      'The ضَمِيْرٌ (Pronoun) inside it, which is “هِيَ”, is the فَاعِلٌ (Doer).',
      'The فِعْلٌ (Verb) “تَزِيْدُ”, along with its فَاعِلٌ (Doer) and مَفْعُوْلٌ بِهِ (Object) join up to become a جُمْلَةٌ فِعْلِيَّةٌ خَبَرِيَّةٌ (Verbal Clause), which in turn becomes the خَبَرٌ (Predicate).',
    ],
    gaps: [
      {
        cite: 'The تَمْيِيْزٌ (Clarifying Noun) and مُمَيَّزٌ (Ambiguous Noun) join up to become the مَفْعُوْلٌ بِهِ (Object) of the فِعْلٌ (Verb) “تَزِيْدُ”.',
        why: 'The book names the تمييز first here; we name a group’s parts in the construction’s order (مميَّز, then تمييز).',
      },
    ],
  },
  {
    id: 'ad-dunya-bil-wasail',
    pages: '32–33',
    text: 'اَلدُّنْيَا بِ|الْوَسَائِلِ لَا بِ|الْفَضَائِلِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلدُّنْيَا', 'ism', 'mubtada'),
      g(
        'jumla_fiiliyya',
        'khabar',
        omitted('يُحْصَلُ', 'fiil_mudari', 'fiil', 'بِ'),
        hidden(null, 'fail', 'يُحْصَلُ', { side: 'before', ref: 'فاعل يحصل' }),
        g(
          'murakkab_atfi',
          'mutaalliq',
          g(
            'jar_majrur',
            'matuf_alayh',
            w('بِ', 'harf_jarr', 'harf_jarr'),
            w('الْوَسَائِلِ', 'ism', 'majrur'),
          ),
          w('لَا', 'harf_atf', 'harf_atf'),
          g('jar_majrur', 'matuf', w('بِ', 'harf_jarr', 'harf_jarr'), w('الْفَضَائِلِ', 'ism', 'majrur')),
        ),
      ),
    ),
    relations: [raabit('فاعل يحصل', 'اَلدُّنْيَا')],
    cites: [
      'The مُبْتَدَأٌ (Subject) and خَبَرٌ (Predicate) join up to become a جُمْلَةٌ إِسْمِيَّةٌ خَبَرِيَّةٌ (Nominal Clause).',
    ],
    gaps: [
      {
        cite: 'جَرٌّ (Preposition) and مَجْرُوْرٌ (Genitive) join up to become مُتَعَلِّقٌ (Connected) – with لَا – to the فِعْلٌ (Verb) “يُحْصَلُ”.',
        why: 'The book makes each جار ومجرور a متعلق of the verb, the second joined to it by لا. A حرف عطف stands only in a مركب عطفي, so the two are recorded as one coupled متعلق: we say the first is the معطوف عليه and the second the معطوف.',
      },
      {
        cite: '“يُحْصَلُ” along with its فَاعِلٌ (Doer) and مُتَعَلِّقَانِ (Two Connections) join up to become a جُمْلَةٌ فِعْلِيَّةٌ خَبَرِيَّةٌ (Verbal Clause), which in turn becomes the خَبَرٌ (Predicate).',
        why: 'Same: one coupled متعلق, so no dual.',
      },
    ],
    notes: [
      'The book does not name the pronoun of يُحْصَلُ ("along with its فاعل"), so it has no text (the narrative prints “∅”: pinned below).',
    ],
  },
  {
    id: 'al-insanu-harisun',
    pages: '34',
    text: 'اَلْإِنْسَانُ حَرِيْصٌ فِيْ|مَا مُنِعَ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلْإِنْسَانُ', 'ism', 'mubtada'),
      g(
        'ism_amil',
        'khabar',
        w('حَرِيْصٌ', 'sifa', 'amil_wasf'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('فِيْ', 'harf_jarr', 'harf_jarr'),
          g(
            'murakkab_tawsifi',
            'majrur',
            w('مَا', 'ism', 'manut'),
            g('jumla_fiiliyya', 'naat', w('مُنِعَ', 'fiil_madi', 'fiil'), hidden('هُوَ', 'fail', 'مُنِعَ')),
          ),
        ),
      ),
    ),
    relations: [raabit('هُوَ', 'مَا')],
    cites: [
      'The مَوْصُوْفٌ (Described Noun) and its صِفَةٌ (Adjective) join up to become the مَجْرُوْرٌ (Genitve) of the جَرٌّ (Preposition).',
      '“حَرِيْصٌ” and its مُتَعَلِّقٌ (Connection) becomes the خَبَرٌ (Predicate).',
    ],
    gaps: [
      {
        cite: 'The فِعْلٌ (Verb) along with its فَاعِلٌ (Doer) join up to become the صِفَةٌ (Adjective) of the مَوْصُوْفَةٌ (Describing Particle).',
        why: 'The book calls this ما a مَوْصُوْفَة (نكرة موصوفة). The registry has no word class for it, so it is recorded as an اسم in the role منعوت, which the narrative calls موصوف.',
      },
    ],
    notes: [
      'The book calls the pronoun of the passive مُنِعَ its فاعل (on p. 25 that of وُعِظَ is its نائب الفاعل); the book is followed.',
    ],
  },
  {
    id: 'as-sidqu-yunji',
    pages: '35–36',
    text: 'اَلصِّدْقُ يُنْجِيْ وَ|الْكِذْبُ يُهْلِكُ',
    tree: g(
      'murakkab_atfi',
      undefined,
      g(
        'jumla_ismiyya',
        'matuf_alayh',
        w('اَلصِّدْقُ', 'ism', 'mubtada'),
        g(
          'jumla_fiiliyya',
          'khabar',
          w('يُنْجِيْ', 'fiil_mudari', 'fiil'),
          hidden('هُوَ', 'fail', 'يُنْجِيْ'),
        ),
      ),
      w('وَ', 'harf_atf', 'harf_atf'),
      g(
        'jumla_ismiyya',
        'matuf',
        w('الْكِذْبُ', 'ism', 'mubtada'),
        g(
          'jumla_fiiliyya',
          'khabar',
          w('يُهْلِكُ', 'fiil_mudari', 'fiil'),
          hidden('هُوَ', 'fail', 'يُهْلِكُ'),
        ),
      ),
    ),
    relations: [raabit('هُوَ#1', 'اَلصِّدْقُ'), raabit('هُوَ#2', 'الْكِذْبُ')],
    cites: [
      'The مُبْتَدَأٌ (Subject) and خَبَرٌ (Predicate) join up to become a جُمْلَةٌ إِسْمِيَّةٌ خَبَرِيَّةٌ (Nominal Clause), which in turn becomes the مَعْطُوْفٌ عَلَيْهِ (Coupled To).',
      'The مُبْتَدَأٌ (Subject) and its خَبَرٌ (Predicate) join up to become a جُمْلَةٌ إِسْمِيَّةٌ خَبَرِيَّةٌ (Nominal Clause), which in turn becomes the مَعْطُوْفٌ (Connection).',
    ],
    gaps: [
      {
        cite: 'مَعْطُوْفٌ (Connection) and مَعْطُوْفٌ عَلَيْهِ (Coupled To) join up to become a جُمْلَةٌ مَعْطُوْفَةٌ (Conjunctive Clause).',
        why: 'The book names the معطوف first here (and on pp. 40 and 45; p. 16 the other way round); we name the parts in the construction’s order.',
      },
    ],
  },
  {
    id: 'ahsin-kama-ahsana',
    pages: '36–37',
    text: 'أَحْسِنْ كَ|مَا أَحْسَنَ اللّٰهُ إِلَيْ|كَ',
    tree: gf(
      'jumla_fiiliyya',
      undefined,
      { 'facet/structure': 'fiiliyya', 'facet/modality': 'amr' },
      w('أَحْسِنْ', 'fiil_amr', 'fiil'),
      hidden('أَنْتَ', 'fail', 'أَحْسِنْ'),
      g(
        'jar_majrur',
        'mutaalliq',
        w('كَ', 'harf_jarr', 'harf_jarr'),
        g(
          'mawsul_sila',
          'majrur',
          w('مَا', 'ism_mawsul', 'mawsul'),
          g(
            'jumla_fiiliyya',
            'sila',
            w('أَحْسَنَ', 'fiil_madi', 'fiil'),
            w('اللّٰهُ', 'alam', 'fail'),
            g(
              'jar_majrur',
              'mutaalliq',
              w('إِلَيْ', 'harf_jarr', 'harf_jarr', { restored: 'إِلَى' }),
              w('كَ', 'damir_muttasil', 'majrur'),
            ),
          ),
        ),
      ),
    ),
    advisories: [
      {
        rule: 'role/sila#requires[0]',
        why: 'The book leaves the عائد of the صلة unsaid (the elided pronoun of أَحْسَنَهُ); the registry asks for one.',
      },
    ],
    cites: [
      'The ضَمِيْرٌ (Pronoun) inside it, which is “أَنْتَ” (You), is the فَاعِلٌ (Doer).',
      'The إِسْمٌ مَوْصُوْلٌ (Relative Pronoun) and its صِلَةٌ (Link) join up to become the مَجْرُوْرٌ (Genitive) of the جَرٌّ (which was “كَ”).',
      '“أَحْسِنْ”, along with its فَاعِلٌ (Doer) and مُتَعَلِّقٌ (Connection), join up to become a جُمْلَةٌ فِعْلِيَّةٌ إِنْشَائِيَّةٌ (Verbal Clause).',
    ],
  },
  {
    id: 'idha-fataka-al-adab',
    pages: '37–38',
    text: 'إِذَا فَاتَ|كَ الْأَدَبُ فَ|الْزَمِ الصَّمْتَ',
    tree: g(
      'jumla_shartiyya',
      undefined,
      w('إِذَا', 'harf_shart', 'adat_shart'),
      g(
        'jumla_fiiliyya',
        'jumlat_shart',
        w('فَاتَ', 'fiil_madi', 'fiil'),
        w('كَ', 'damir_muttasil', 'maful_bih'),
        w('الْأَدَبُ', 'ism', 'fail'),
      ),
      g(
        'jumla_fiiliyya',
        'jawab_shart',
        w('فَ', 'harf_rabit', 'harf_rabit'),
        w('الْزَمِ', 'fiil_amr', 'fiil'),
        hidden('أَنْتَ', 'fail', 'الْزَمِ'),
        w('الصَّمْتَ', 'ism', 'maful_bih'),
      ),
    ),
    cites: [
      'الْأَدَبُ = فَاعِلٌ (of “فَاتَ”).',
      'The شَرْطٌ (Condition) along with its جَزَاءٌ (Result) join up to become a جُمْلَةٌ شَرْطِيَّةٌ جَزَائِيَّةٌ (Conditional Clause).',
    ],
    gaps: [
      {
        cite: 'فَ = جَزَائِيَّةٌ (Result).',
        why: 'The book calls it the فاء الجزائية; the role is labelled رابط الجواب, with no tarkīb-school name.',
      },
      {
        cite: 'The فِعْلٌ (Verb) along with its فَاعِلٌ (Doer) and مَفْعُوْلٌ بِهِ (Object) join up to become a جُمْلَةٌ فِعْلِيَّةٌ (Verbal Clause), which in turn becomes the جَزَاءٌ (Result) of the شَرْطٌ (Condition).',
        why: 'We do not say whose جزاء a clause is («of the شرط»): role/jawab_shart has no `of`.',
      },
    ],
  },
  {
    id: 'idha-fataka-al-haya',
    pages: '38–39',
    text: 'إِذَا فَاتَ|كَ الْحَيَاءُ فَ|افْعَلْ مَا شِئْتَ',
    tree: g(
      'jumla_shartiyya',
      undefined,
      w('إِذَا', 'harf_shart', 'adat_shart'),
      g(
        'jumla_fiiliyya',
        'jumlat_shart',
        w('فَاتَ', 'fiil_madi', 'fiil'),
        w('كَ', 'damir_muttasil', 'maful_bih'),
        w('الْحَيَاءُ', 'ism', 'fail'),
      ),
      g(
        'jumla_fiiliyya',
        'jawab_shart',
        w('فَ', 'harf_rabit', 'harf_rabit'),
        w('افْعَلْ', 'fiil_amr', 'fiil'),
        hidden('أَنْتَ', 'fail', 'افْعَلْ'),
        g(
          'mawsul_sila',
          'maful_bih',
          w('مَا', 'ism_mawsul', 'mawsul'),
          g('jumla_fiiliyya', 'sila', w('شِئْتَ', 'fiil_madi', 'fiil'), inside('أَنْتَ', 'fail', 'شِئْتَ')),
        ),
      ),
    ),
    advisories: [
      {
        rule: 'role/sila#requires[0]',
        why: 'The book leaves the عائد of the صلة unsaid (شِئْتَهُ: an elided object pronoun); the registry asks for one.',
      },
    ],
    cites: [
      'The ضَمِيْرٌ (Pronoun) inside it, which is “أَنْتَ” (You), is the فَاعِلٌ (Doer).',
      'The مَوْصُوْلٌ (Relative Pronoun) along with its صِلَةٌ (Link) join up to become the مَفْعُوْلٌ بِهِ (Object) of the فِعْلٌ (Verb) “إِفْعَلْ”.',
      'The فِعْلٌ (Verb) along with its فَاعِلٌ (Doer) and مَفْعُوْلٌ بِهِ (Object) join up to become a جُمْلَةٌ فِعْلِيَّةٌ (Verbal Clause), which in turn becomes the جَزَاءٌ (Result).',
    ],
  },
  {
    id: 'al-hayatu-ka-zilli',
    pages: '39–40',
    text: 'اَلْحَيَاةُ كَ|ظِلِّ الْجُدْرَانِ وَ|النَّبَاتِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      w('اَلْحَيَاةُ', 'ism', 'mubtada'),
      g(
        'ism_amil',
        'khabar',
        omitted('كَائِنَةٌ', 'ism_fail', 'amil_wasf', 'كَ'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('كَ', 'harf_jarr', 'harf_jarr'),
          g(
            'murakkab_idafi',
            'majrur',
            w('ظِلِّ', 'ism', 'mudaf'),
            g(
              'murakkab_atfi',
              'mudaf_ilayh',
              w('الْجُدْرَانِ', 'ism', 'matuf_alayh'),
              w('وَ', 'harf_atf', 'harf_atf'),
              w('النَّبَاتِ', 'ism', 'matuf'),
            ),
          ),
        ),
      ),
    ),
    cites: [
      'مُضَافٌ (Possession) and مُضَافٌ إِلَيْهِ (Possessor) join up to become the مَجْرُوْرٌ (Genitive) of the جَرٌّ (Preposition).',
      '“كَائِنَةٌ” along with its مُتَعَلِّقٌ (Connection) join up to become the خَبَرٌ (Predicate).',
    ],
    gaps: [
      {
        cite: 'مَعْطُوْفٌ (Connection) and مَعْطُوْفٌ عَلَيْهِ (Coupled To) join up to become the مُضَافٌ إِلَيْهِ (Possessor).',
        why: 'The book names the معطوف first; we name the parts in the construction’s order.',
      },
    ],
  },
  {
    id: 'al-aqilu-al-mahrum',
    pages: '40–41',
    text: 'اَلْعَاقِلُ الْمَحْرُوْمُ خَيْرٌ مِنَ الْجَاهِلِ الْمَرْزُوْقِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      g('murakkab_tawsifi', 'mubtada', w('اَلْعَاقِلُ', 'ism', 'manut'), w('الْمَحْرُوْمُ', 'sifa', 'naat')),
      g(
        'ism_amil',
        'khabar',
        w('خَيْرٌ', 'sifa', 'amil_wasf'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('مِنَ', 'harf_jarr', 'harf_jarr'),
          g(
            'murakkab_tawsifi',
            'majrur',
            w('الْجَاهِلِ', 'ism', 'manut'),
            w('الْمَرْزُوْقِ', 'sifa', 'naat'),
          ),
        ),
      ),
    ),
    cites: [
      'مَوْصُوْفٌ (Described Noun) and صِفَةٌ (Adjective) join up to become the مُبْتَدَأٌ (Subject).',
      'مَوْصُوْفٌ (Described Noun) and صِفَةٌ (Adjective) join up to become the مَجْرُوْرٌ (Genitive) of the جَرٌّ (Preposition).',
      '“خَيْرٌ” and its مُتَعَلِّقٌ (Connection) join up to become the خَبَرٌ (Predicate).',
    ],
  },
  {
    id: 'an-nahwu-fil-kalam',
    pages: '41–42',
    text: 'اَلنَّحْوُ فِيْ الْكَلَامِ كَ|الْمِلْحِ فِيْ الطَّعَامِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      g(
        'murakkab_hali',
        'mubtada',
        w('اَلنَّحْوُ', 'ism', 'dhu_al_hal'),
        g(
          'ism_amil',
          'hal',
          omitted('كَائِنًا', 'ism_fail', 'amil_wasf', 'فِيْ#1'),
          g(
            'jar_majrur',
            'mutaalliq',
            w('فِيْ', 'harf_jarr', 'harf_jarr'),
            w('الْكَلَامِ', 'ism', 'majrur'),
          ),
        ),
      ),
      g(
        'ism_amil',
        'khabar',
        omitted('كَائِنٌ', 'ism_fail', 'amil_wasf', 'كَ'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('كَ', 'harf_jarr', 'harf_jarr'),
          g(
            'murakkab_hali',
            'majrur',
            w('الْمِلْحِ', 'ism', 'dhu_al_hal'),
            g(
              'ism_amil',
              'hal',
              omitted('كَائِنًا', 'ism_fail', 'amil_wasf', 'فِيْ#2'),
              g(
                'jar_majrur',
                'mutaalliq',
                w('فِيْ', 'harf_jarr', 'harf_jarr'),
                w('الطَّعَامِ', 'ism', 'majrur'),
              ),
            ),
          ),
        ),
      ),
    ),
    cites: [
      '“كَائِنًا” and its مُتَعَلِّقٌ (Connection) join up to become the حَالٌ (Condition) of the ذُوْ الْحَالِ (which is “اَلنَّحْوُ”).',
      'The ذُوْ الْحَالِ (Owner of the Condition and its حَالٌ (Condition) join up to become the مُبْتَدَأٌ (Subject).',
      'ذُوْ الْحَالِ (Owner of the Condition) and its حَالٌ (Condition) join up to become the مَجْرُوْرٌ (Genitive) of the جَرٌّ (Preposition).',
    ],
    gaps: [
      {
        cite: 'كَائِنًا is in the word-form of إِسْمُ الْفَاعِلِ, and is مَحْذُوْفٌ (Omitted).',
        why: 'An elided noun gets no line of its own; it is named only where its متعلق joins it («Connected with “كَائِنًا”, which is محذوف»). An elided verb does get one.',
      },
    ],
  },
  {
    id: 'inna-al-balaa',
    pages: '42–43',
    text: 'إِنَّ الْبَلَاءَ مُوَكَّلٌ بِ|الْمَنْطِقِ',
    tree: gf(
      'jumla_inna',
      undefined,
      { 'facet/structure': 'ismiyya', 'facet/modality': 'khabariyya' },
      w('إِنَّ', 'harf_nasikh', 'harf_nasikh'),
      w('الْبَلَاءَ', 'ism', 'ism_inna'),
      g(
        'ism_amil',
        'khabar_inna',
        w('مُوَكَّلٌ', 'ism_maful', 'amil_wasf'),
        g(
          'jar_majrur',
          'mutaalliq',
          w('بِ', 'harf_jarr', 'harf_jarr'),
          w('الْمَنْطِقِ', 'ism', 'majrur'),
        ),
      ),
    ),
    cites: [
      'الْبَلَاءَ = إِسْمُ إِنَّ (The Noun of إِنَّ).',
      'The جَرٌّ (Preposition) and مَجْرُوْرٌ (Genitive) join up to become مُتَعَلِّقٌ (Connected) with “مُوَكَّلٌ”.',
      '“مُوَكَّلٌ” and its مُتَعَلِّقٌ (Connection) join up to become the خَبَرٌ (Predicate) of إِنَّ.',
      '“إِنَّ” along with its noun and predicate join up to become a جُمْلَةٌ إِسْمِيَّةٌ خَبَرِيَّةٌ (Nominal Clause).',
    ],
    gaps: [
      {
        cite: 'إِنَّ = حَرْفٌ مُشَبَّهَةٌ بِالْفِعْلِ (Verb Resembling Particle).',
        why: 'The registry lists حرف مشبه بالفعل as another name of role/harf_nasikh but not as the tarkīb school’s, so the narrative says حرف ناسخ.',
      },
    ],
    notes: [
      'The structure and modality facets are set so the clause is named جملة اسمية خبرية, as the book names it; without them it is «جملة إن وأخواتها».',
    ],
  },
  {
    id: 'absaru-an-nas',
    pages: '43–44',
    text: 'أَبْصَرُ النَّاسِ مَنْ نَظَرَ إِلَى عُيُوْبِ|هِ',
    tree: g(
      'jumla_ismiyya',
      undefined,
      g(
        'murakkab_idafi',
        'mubtada',
        w('أَبْصَرُ', 'ism_tafdil', 'mudaf'),
        w('النَّاسِ', 'ism', 'mudaf_ilayh'),
      ),
      g(
        'mawsul_sila',
        'khabar',
        w('مَنْ', 'ism_mawsul', 'mawsul'),
        g(
          'jumla_fiiliyya',
          'sila',
          w('نَظَرَ', 'fiil_madi', 'fiil'),
          hidden('هُوَ', 'fail', 'نَظَرَ'),
          g(
            'jar_majrur',
            'mutaalliq',
            w('إِلَى', 'harf_jarr', 'harf_jarr'),
            g(
              'murakkab_idafi',
              'majrur',
              w('عُيُوْبِ', 'ism', 'mudaf'),
              w('هِ', 'damir_muttasil', 'mudaf_ilayh'),
            ),
          ),
        ),
      ),
    ),
    relations: [aid('هُوَ', 'مَنْ')],
    cites: [
      'مُضَافٌ (Possession) and مُضَافٌ إِلَيْهِ (Possessor) join up to become the مُبْتَدَأٌ (Subject).',
      'هِ = A ضَمِيْرٌ (Pronoun), which is the مُضَافٌ إِلَيْهِ (Possessor).',
      '“نَظَرَ” along with its فَاعِلٌ (Doer) and مُتَعَلِّقٌ (Connection) join up to become the صِلَةٌ (Link) of the مَوْصُوْلٌ (which was “مَنْ”).',
      'The مَوْصُوْلٌ (Relative Pronoun) and its صِلَةٌ (Link) join up to become the خَبَرٌ (Predicate).',
    ],
    gaps: [
      {
        cite: 'جَرٌّ (Preposition) and its مَجْرُوْرٌ (Genitive) join up to become the مُتَعَلِّقٌ (Connection) of the فِعْلٌ (Verb) “نَظَرَ”.',
        why: 'We say «Connected with “نَظَرَ”», naming the verb by its word, not «the متعلق of the فعل».',
      },
    ],
  },
  {
    id: 'awwalu-al-ghadab',
    pages: '44–45',
    text: 'أَوَّلُ الْغَضَبِ جُنُوْنٌ وَ|آخِرُ|هُ نَدَمٌ',
    tree: g(
      'murakkab_atfi',
      undefined,
      g(
        'jumla_ismiyya',
        'matuf_alayh',
        g('murakkab_idafi', 'mubtada', w('أَوَّلُ', 'ism', 'mudaf'), w('الْغَضَبِ', 'ism', 'mudaf_ilayh')),
        w('جُنُوْنٌ', 'ism', 'khabar'),
      ),
      w('وَ', 'harf_atf', 'harf_atf'),
      g(
        'jumla_ismiyya',
        'matuf',
        g(
          'murakkab_idafi',
          'mubtada',
          w('آخِرُ', 'ism', 'mudaf'),
          w('هُ', 'damir_muttasil', 'mudaf_ilayh'),
        ),
        w('نَدَمٌ', 'ism', 'khabar'),
      ),
    ),
    cites: [
      'مُبْتَدَأٌ (Subject) and خَبَرٌ (Predicate) join up to become a جُمْلَةٌ إِسْمِيَّةٌ (Nominal Clause), which becomes مَعْطُوْفٌ عَلَيْهِ (Coupled To).',
      'مُبْتَدَأٌ (Subject) and خَبَرٌ (Predicate) join up to become a جُمْلَةٌ إِسْمِيَّةٌ (Nominal Clause), which in turn becomes the مَعْطُوْفٌ (Connection).',
    ],
    gaps: [
      {
        cite: 'مَعْطُوْفٌ (Connection) and مَعْطُوْفٌ عَلَيْهِ (Coupled To) join up to become a جُمْلَةٌ مَعْطُوْفَةٌ (Conjunctive Clause).',
        why: 'The book names the معطوف first; we name the parts in the construction’s order.',
      },
    ],
  },
];
