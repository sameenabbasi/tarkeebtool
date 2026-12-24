/**
 * What's new: one entry per deploy that learners will notice, newest first (docs/decisions.md,
 * "What's new"). Every push to master deploys (docs/deployment.md); a push with such a change
 * adds its entry at the top in the same commit. CI-only or internal pushes add nothing.
 *
 * Write for learners, in plain words: what they can now do, not which file changed.
 */
export type ChangeKind = 'added' | 'improved' | 'fixed';

export interface Change {
  kind: ChangeKind;
  text: string;
}

export interface Deploy {
  /**
   * Stable and unique: the date, plus -2, -3… for a later deploy the same day. Browsers remember
   * the newest id they have shown, so never change one once it is deployed.
   */
  id: string;
  /** YYYY-MM-DD, the day it went out. */
  date: string;
  title: string;
  changes: Change[];
}

export const DEPLOYS: readonly Deploy[] = [
  {
    id: '2026-12-22-2',
    date: '2026-12-22',
    title: 'Dark theme',
    changes: [
      {
        kind: 'added',
        text: 'Settings has a Theme choice: Light, Dark or Match device. Export has the diagram in both: light prints well, dark suits a dark page.',
      },
    ],
  },
  {
    id: '2026-12-22',
    date: '2026-12-22',
    title: 'Colour by construction and transliteration',
    changes: [
      {
        kind: 'added',
        text: 'Settings → Colour by construction gives each construction one colour, so كان, its اسم and its خبر match.',
      },
      {
        kind: 'added',
        text: 'Settings → Transliteration writes each grammar label in Latin letters under the Arabic (مبتدأ · mubtadaʾ).',
      },
    ],
  },
  {
    id: '2026-12-19-2',
    date: '2026-12-19',
    title: 'Saving when you leave a sentence',
    changes: [
      {
        kind: 'fixed',
        text: 'If you reopen a sentence while your last edit is saving, the editor waits for that save before showing your work. Signing out also waits, so edits stay with the right account.',
      },
    ],
  },
  {
    id: '2026-12-19',
    date: '2026-12-19',
    title: 'Start with a word’s basic type',
    changes: [
      {
        kind: 'improved',
        text: 'Choose اسم، فعل or حرف first, then pick a role under الإعراب or a precise type under الصرف. Add the other label if you want, or Skip to the next word. The choices are in Arabic; you can still search in English.',
      },
      {
        kind: 'improved',
        text: 'The labelling menu puts the word first and outlines its controls. On wider screens, Split, Group and Undo stay on one bar; look under More for Word forms and other tools.',
      },
      {
        kind: 'improved',
        text: 'The Library, word banks and Grammar map use the same paper header as the editor. On wide screens, header controls sit at the edges; on a phone, the Library’s three shortcuts fit on one row.',
      },
      {
        kind: 'improved',
        text: 'Gray type tags are easier to tell apart from case-coloured roles. The current word has one outline, a check marks a word picked for a group, and a failed save offers Retry.',
      },
      {
        kind: 'fixed',
        text: 'Arabic labels fit inside their tags, and relation labels no longer cover one another.',
      },
      {
        kind: 'added',
        text: 'Turn on Generated text in Settings to read I’rab, Tarkib and Sarf below the diagram. It starts off; you can still export the text either way.',
      },
      {
        kind: 'improved',
        text: 'Use Group when you’re ready, without a reminder after the last word. You can review member roles inside a group and place an implied word before or after its neighbour.',
      },
      {
        kind: 'fixed',
        text: 'Split stays within reach as you pan. On a phone, starting another group brings the nearby words back onto the screen.',
      },
    ],
  },
  {
    id: '2026-12-17',
    date: '2026-12-17',
    title: 'Label a word as the book does, one book’s terms, and search with a Latin keyboard',
    changes: [
      {
        kind: 'improved',
        text: 'A word now needs only one label, as Tasheel al-Nahw writes its boxes: its role (فاعل, مجرور) or its type (فعل, حرف جر). One menu offers both. Want both on every word? Turn on Ask both in the menu. A word with nothing to say, like the تاء of جاءتْ, can be left out.',
      },
      {
        kind: 'added',
        text: 'Tap a labelled word again to change its label or add the other half. Form in the menu asks for a word’s form (its tense, number and so on) only where you want it.',
      },
      {
        kind: 'improved',
        text: 'The grammar terms now follow one book, Tasheel al-Nahw. You will see صفة and موصوف where نعت and منعوت were, مجرور for اسم مجرور, غير منصرف for ممنوع من الصرف, تأكيد for توكيد, and شرط and جزاء for the two halves of a condition. The old words still work in every search box.',
      },
      {
        kind: 'improved',
        text: 'The role menu is grouped as the book’s chapters: المرفوعات, المنصوبات, المجرورات, التوابع and العوامل. The Grammar map shows the same groups.',
      },
      {
        kind: 'added',
        text: 'An exception can be grouped as the book does: the مستثنى منه, its حرف الاستثناء and the مستثنى join, and the group takes the role (the فاعل in جاء القوم إلا زيدا). In نعم الرجل زيد, mark زيد as مبتدأ with مخصوص بالمدح.',
      },
      {
        kind: 'added',
        text: 'Every search box now finds Arabic from Latin letters, so you need no Arabic keyboard: fa3l finds فاعل, mbtda مبتدأ, mDaf ilyh مضاف إليه. Type the word key by key: 3 is ع, 7 is ح, th kh dh gh sh are ث خ ذ غ ش, and five pairs depend on case (d د, D ض · z ز, Z ظ · s س, S ص · t ت, T ط · h ه, H ح). Leave the vowels out (mf3l finds مفعول) or write them as you say them (kitab, huwa).',
      },
      {
        kind: 'improved',
        text: 'In the menus, 3 and 7 now type once you have started a search; in an empty field they still pick by number, so begin a search with e or H for those two letters. When nothing matches, the box says how it read what you typed.',
      },
    ],
  },
  {
    id: '2026-11-30-3',
    date: '2026-11-30',
    title: 'Word forms (ṣarf)',
    changes: [
      {
        kind: 'added',
        text: 'Word forms: press t, or Word forms in the toolbar (under ⋯ on a phone), to walk through the sentence and record each word’s form. A verb asks its tense, its conjugation (#1 to #14, as your course tables them), its voice and its form, (ن) (ض) … or II to X. A noun asks its kind (جامد، مصدر، مشتق), its number, whether it is a diptote and why, and its ending. Skip any word; labelling works as before.',
      },
      {
        kind: 'improved',
        text: 'The Inspector sorts a word’s details into الإعراب, الصرف and المعجم, and shows only what fits the word: a past verb has no case sign to ask, a particle no form. One tap on the conjugation table sets person, gender and number together.',
      },
      {
        kind: 'improved',
        text: 'The i’rab now says why a sign stands in for another, and where a hidden vowel sits: «نيابة عن الكسرة», «لأنه غير منصرف», «للعلمية والعجمة», «الضمة المقدرة على الألف». A new الصرف tab lists each word’s form, source verb and pattern, and the text export includes it.',
      },
      {
        kind: 'added',
        text: 'New checks, each with “I mean this”: a sign that the word’s recorded number or kind does not take, a نعت or خبر that does not agree, and more objects than a verb’s recorded transitivity allows. They speak only about what you recorded.',
      },
      {
        kind: 'added',
        text: 'The Grammar map has a Sarf view: the verb forms with their conjugation tables, the three kinds of noun, and the declension classes with their sign in each case.',
      },
      {
        kind: 'improved',
        text: 'Vocab entries hold a word’s facts (gender, human or non-human, diptote, ending, transitivity…), a verb’s form is picked from your course’s forms instead of starting at the first, and Use this entry on the Notes card copies an entry’s facts onto the word in one step you can undo.',
      },
    ],
  },
  {
    id: '2026-11-30-2',
    date: '2026-11-30',
    title: 'Tarkeeb on your phone',
    changes: [
      {
        kind: 'added',
        text: 'Tarkeeb now works on a phone. Tap a word and a sheet comes up from the bottom with its type, then its role; once it has its role, the next word or part that needs work comes up by itself. The practice sentence takes 30 taps.',
      },
      {
        kind: 'added',
        text: 'To split a word, tap the first and last letter of a part, then Make part; the usual ending is already marked for you. Press and hold a word to start picking words to group, or hold it and drag it into a group.',
      },
      {
        kind: 'added',
        text: 'On a phone the tools sit in a bar along the bottom (along the side when the phone is turned), and Notes, the Inspector, Export and Settings are under ⋯. The diagram follows the word you are on, and a button in the card shows the whole sentence at once.',
      },
      {
        kind: 'improved',
        text: 'Contents, Notes and the Inspector open full height on a phone, and stay clear of the keyboard while you type. The vocab bank shows cards instead of a table.',
      },
      {
        kind: 'improved',
        text: 'On a touch screen, an iPad too, buttons are big enough for a finger, search boxes wait for a tap before the keyboard comes up, and How it works explains taps first.',
      },
    ],
  },
  {
    id: '2026-11-30',
    date: '2026-11-30',
    title: 'Search the grammar map',
    changes: [
      {
        kind: 'added',
        text: 'The Grammar map has a search (press / to jump to it). Type مجرور, majrur or "object of a preposition": the term gets a map of its own, with what uses it on the right and what can fill it on the left. Click any term on it to walk there.',
      },
      {
        kind: 'added',
        text: 'With a term open, ask "Can جملة be a مفعول به?" just under the search. The answer is Yes, No, Only when, or which kinds can, with the reason and the path through the grammar that proves it. The address keeps the question, so you can share it.',
      },
      {
        kind: 'improved',
        text: 'Searching for a grammar term, on the map, in the role menus and in My terms, is more forgiving of how you spell a transliteration: majoor finds مجرور and mafool bihi finds مفعول به.',
      },
    ],
  },
  {
    id: '2026-11-27-5',
    date: '2026-11-27',
    title: "Clearer i'rab and tarkib text",
    changes: [
      {
        kind: 'added',
        text: "The i'rab names the preposition behind a مجرور (اسم مجرور بـ«مِنْ», or بالباء) and gives common particles their full description, for example لم: حرف نفي وقلب وجزم.",
      },
      {
        kind: 'added',
        text: "In the Inspector you can record why a word is built on its ending (سبب البناء), for example لاتصاله بضمير رفع متحرك, and the i'rab says it. A مضارع with a recorded jazm or naṣb names the particle that caused it.",
      },
      {
        kind: 'improved',
        text: "The i'rab now reads like the i'rab books. A hidden pronoun is said with its verb (وفاعله مستتر فيه جوازا), a نعت or معطوف names what it follows, and a جار ومجرور says what it is attached to, even when that word is omitted.",
      },
      {
        kind: 'improved',
        text: "The sentences now come after the words, each with its place, its kind (اسمية or فعلية) and whether it is كبرى or صغرى. Pronouns show their place (في محل …) without you marking them as built, and the i'rab ends with the other ways a part can be read.",
      },
      {
        kind: 'improved',
        text: 'The tarkib text now reads like the book Solving Tarkeeb. Every term has its English beside it, for example مضاف (Possessed). A phrase says whose part it becomes, a جار ومجرور says what it is connected with, and a sentence inside a sentence is named before it takes its role.',
      },
      {
        kind: 'improved',
        text: "If you record a verb's number, gender and person, the tarkib text gives its word form. It also lists the other ways a part can be analysed.",
      },
      {
        kind: 'fixed',
        text: "In the i'rab, quoted speech and other sentences inside a sentence now show the right place (for example في محل نصب), and each phrase's line comes straight after its last word.",
      },
      {
        kind: 'fixed',
        text: 'A pronoun that links back now reads «وهو الرابط، يعود على …», and an omitted word says what shows it («دلّ عليه …»).',
      },
      {
        kind: 'fixed',
        text: 'Both texts use the plain name of each term, without the extra notes from the menus, and a command sentence is named جملة فعلية إنشائية.',
      },
      {
        kind: 'fixed',
        text: 'The tarkib text no longer shows half-finished lines while you are still labelling.',
      },
    ],
  },
  {
    id: '2026-11-27-4',
    date: '2026-11-27',
    title: 'A map of the grammar',
    changes: [
      {
        kind: 'added',
        text: 'Grammar map, from the Library: every construction, the roles it takes and what can fill each one, in one picture you can move around and zoom. Open a family of roles, such as العمد, to see its roles, or open a construction, such as جملة اسمية, to see it on its own. The full screen button beside the zoom buttons gives the map the whole screen.',
      },
      {
        kind: 'added',
        text: 'Download SVG saves the whole picture at full size, even the parts you have not opened. The map works without signing in, and when you are signed in your own terms are on it too.',
      },
    ],
  },
  {
    id: '2026-11-27-3',
    date: '2026-11-27',
    title: 'Grammar checks',
    changes: [
      {
        kind: 'fixed',
        text: 'The hints about what can fill a role follow the grammar books more closely. A مصدر مؤول is no longer offered as a حال, تمييز, نعت or مضاف, and a pronoun is no longer accepted as a نعت or حال.',
      },
      {
        kind: 'fixed',
        text: 'The فاء of a جواب الشرط (رابط الجواب) can be labelled in any kind of clause, and عسى زيدٌ أن يقوم is accepted with its أن-clause as خبر.',
      },
      {
        kind: 'improved',
        text: 'A clause that follows another (معطوف، بدل، توكيد) now shows the right function: following a single word, a clause with a position, or a clause without one.',
      },
      {
        kind: 'added',
        text: 'Three new word types: حرف تعليل, تاء التأنيث الساكنة and نون الوقاية.',
      },
      {
        kind: 'improved',
        text: 'The role of an attached prepositional phrase is now written متعلِّق.',
      },
    ],
  },
  {
    id: '2026-11-27-2',
    date: '2026-11-27',
    title: 'What’s new',
    changes: [
      {
        kind: 'added',
        text: 'This page: what changed in each update, newest first. A dot on its button in the Library means there is something you haven’t seen yet.',
      },
    ],
  },
  {
    id: '2026-11-27',
    date: '2026-11-27',
    title: 'Tarkeeb is online',
    changes: [
      {
        kind: 'added',
        text: 'Accounts: sign up and sign in from anywhere. Your analyses, notes, vocab and terms are yours alone.',
      },
      {
        kind: 'added',
        text: 'The Library: carry on where you left off, open a book, or go to your vocab bank.',
      },
      {
        kind: 'added',
        text: 'Books: the first story of قصص النبيين (Ibrāhīm), the spec examples and practice sentences, with a contents panel to move around in them.',
      },
      {
        kind: 'added',
        text: 'The editor: split words into parts, label each part’s type and role, group them, and read the diagram and the generated iʿrāb.',
      },
      {
        kind: 'added',
        text: 'Your own notes and highlights on the diagram, your own grammar terms, and a vocab bank of isms, verbs and particles.',
      },
      {
        kind: 'added',
        text: 'Export a sentence as an SVG diagram, as text, or as JSON.',
      },
    ],
  },
];
