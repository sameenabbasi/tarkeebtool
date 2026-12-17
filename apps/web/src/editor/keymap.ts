/**
 * Every editor shortcut, once (labelling flow v2 · A · Vim). This table feeds the global key
 * handler, the `<Kbd>` hints, `aria-keyshortcuts`, the Info modal's key list, the `?` key sheet
 * and the which-key hint line under the card. Pure: unit-tested in keymap.test.ts.
 *
 * Letters and digits match the physical key (`e.code`: KeyH, Digit1, Numpad1), so shortcuts work
 * with an Arabic layout active; symbols match their character, or their usual physical key.
 */

/** Normal: the cursor moves, verbs act. Visual: motions extend a selection. Relate: a source is
 * marked, the cursor looks for the target. Fill: a hole waits for what fills it. Hints: letter
 * hints are up for a jump. Form: the ṣarf pass is on a word (docs/HANDOFF-sarf.md §2d; its keys
 * act in its card). List: outside the diagram (the Contents panel, tabs, the vocab and
 * terms lists), where the same keys move through squares, tabs and rows. Grammar: the Grammar
 * map page outside a field; grammarField: in its search fields (docs/HANDOFF-grammar-search.md §7). */
export type Mode =
  | 'normal'
  | 'visual'
  | 'relate'
  | 'fill'
  | 'hints'
  | 'form'
  | 'list'
  | 'grammar'
  | 'grammarField';

export type KeyId =
  | 'left'
  | 'right'
  | 'next'
  | 'prev'
  | 'down'
  | 'up'
  | 'first'
  | 'last'
  | 'nextTodo'
  | 'prevTodo'
  | 'jump'
  | 'extendLeft'
  | 'extendRight'
  | 'enter'
  | 'ism'
  | 'fiil'
  | 'harf'
  | 'role'
  | 'construction'
  | 'repeat'
  | 'split'
  | 'implied'
  | 'relate'
  | 'visual'
  | 'toggle'
  | 'group'
  | 'erase'
  | 'collapse'
  | 'undo'
  | 'redo'
  | 'inspector'
  | 'notes'
  | 'prevSentence'
  | 'nextSentence'
  | 'keys'
  | 'escape'
  | 'sarf'
  | 'formPick'
  | 'formLeft'
  | 'formRight'
  | 'formNextRow'
  | 'formPrevRow'
  | 'formEnter'
  | 'formClear'
  | 'formSkip'
  | 'formPrevWord'
  | 'listLeft'
  | 'listRight'
  | 'listUp'
  | 'listDown'
  | 'listFirst'
  | 'listLast'
  | 'listOpen'
  | 'search'
  | 'listEscape'
  | 'graphSearch'
  | 'graphAsk'
  | 'graphLinks'
  | 'graphActivate'
  | 'graphEscape'
  | 'graphHistory'
  | 'graphDown'
  | 'graphUp'
  | 'graphPickDigit'
  | 'graphPick'
  | 'graphToAsk'
  | 'graphFieldEscape'
  | 'graphDrop';

/** One way to press a shortcut. `code`: physical keys (Shift must match `shift`). `key`: the
 * character or named key (Shift must match `shift`, unless `anyShift`). `mod`: Ctrl or ⌘. */
export interface Chord {
  code?: readonly string[];
  key?: string;
  shift?: boolean;
  anyShift?: boolean;
  mod?: boolean;
}

export type Section =
  | 'Move'
  | 'Label'
  | 'Build'
  | 'Word forms'
  | 'Edit'
  | 'View'
  | 'Contents, vocab and terms'
  | 'Grammar map';

export interface KeyDef {
  id: KeyId;
  /** As shown on `<Kbd>`s, one entry per alternative ("h", "←"). */
  keys: readonly string[];
  chords: readonly Chord[];
  /** What it does, for the key sheet and the Info modal. */
  label: string;
  /** When it applies, in words. */
  when: string;
  section: Section;
  modes: readonly Mode[];
  /** Fires again while held (motions only; verbs ignore key repeat). */
  repeat?: boolean;
}

const MOVING: Mode[] = ['normal', 'visual', 'relate', 'fill'];
const letter = (c: string, extra: Partial<Chord> = {}): Chord => ({
  code: [`Key${c.toUpperCase()}`],
  ...extra,
});
const digit = (d: string): Chord => ({ code: [`Digit${d}`, `Numpad${d}`] });

export const KEYMAP: readonly KeyDef[] = [
  // ---- Move
  {
    id: 'left',
    keys: ['h', '←'],
    chords: [letter('h'), { key: 'ArrowLeft' }],
    label: 'Move to the neighbour on the left (in Arabic, the next word)',
    when: 'Anywhere in the diagram',
    section: 'Move',
    modes: MOVING,
    repeat: true,
  },
  {
    id: 'right',
    keys: ['l', '→'],
    chords: [letter('l'), { key: 'ArrowRight' }],
    label: 'Move to the neighbour on the right (the previous word)',
    when: 'Anywhere in the diagram',
    section: 'Move',
    modes: MOVING,
    repeat: true,
  },
  {
    id: 'next',
    keys: ['w'],
    chords: [letter('w')],
    label: 'Next node in reading order',
    when: 'Parts, then groups bottom-up',
    section: 'Move',
    modes: MOVING,
    repeat: true,
  },
  {
    id: 'prev',
    keys: ['b'],
    chords: [letter('b')],
    label: 'Previous node in reading order',
    when: 'Parts, then groups bottom-up',
    section: 'Move',
    modes: MOVING,
    repeat: true,
  },
  {
    id: 'down',
    keys: ['j', '↓'],
    chords: [letter('j'), { key: 'ArrowDown' }],
    label: 'Down to the parent bracket',
    when: 'Brackets hang below their members',
    section: 'Move',
    modes: MOVING,
    repeat: true,
  },
  {
    id: 'up',
    keys: ['k', '↑'],
    chords: [letter('k'), { key: 'ArrowUp' }],
    label: 'Up to the child you came from, else the head, else the first child',
    when: 'On a group',
    section: 'Move',
    modes: MOVING,
    repeat: true,
  },
  {
    id: 'first',
    keys: ['0'],
    chords: [digit('0')],
    label: 'First part',
    when: 'Anywhere',
    section: 'Move',
    modes: MOVING,
  },
  {
    id: 'last',
    keys: ['$'],
    chords: [
      { key: '$', anyShift: true },
      { code: ['Digit4'], shift: true },
    ],
    label: 'Last part',
    when: 'Anywhere',
    section: 'Move',
    modes: MOVING,
  },
  {
    id: 'nextTodo',
    keys: ['n'],
    chords: [letter('n')],
    label: 'Next node that still needs a label',
    when: 'A part without class or role, a group without construction or role, an empty slot',
    section: 'Move',
    modes: MOVING,
    repeat: true,
  },
  {
    id: 'prevTodo',
    keys: ['N'],
    chords: [letter('n', { shift: true })],
    label: 'Previous node that still needs a label',
    when: 'As n, backwards',
    section: 'Move',
    modes: MOVING,
    repeat: true,
  },
  {
    id: 'jump',
    keys: ['f'],
    chords: [letter('f')],
    label: 'Jump: type the letters shown on a node',
    when: 'Esc cancels',
    section: 'Move',
    modes: MOVING,
  },
  {
    id: 'extendLeft',
    keys: ['Shift+←'],
    chords: [{ key: 'ArrowLeft', shift: true }],
    label: 'Extend the selection to the left',
    when: 'Starts visual mode',
    section: 'Move',
    modes: ['normal', 'visual'],
    repeat: true,
  },
  {
    id: 'extendRight',
    keys: ['Shift+→'],
    chords: [{ key: 'ArrowRight', shift: true }],
    label: 'Extend the selection to the right',
    when: 'Starts visual mode',
    section: 'Move',
    modes: ['normal', 'visual'],
    repeat: true,
  },
  // ---- Label
  {
    id: 'enter',
    keys: ['Enter'],
    chords: [{ key: 'Enter' }],
    label: 'What a click does: label a part, a group’s construction, fill a slot',
    when: 'Visual: group the selection. Relate: relate to this node',
    section: 'Label',
    modes: MOVING,
  },
  {
    id: 'ism',
    keys: ['1'],
    chords: [digit('1')],
    label: 'Label it اسم (with Ask both, then its role)',
    when: 'On a part',
    section: 'Label',
    modes: ['normal'],
  },
  {
    id: 'fiil',
    keys: ['2'],
    chords: [digit('2')],
    label: 'Label it فعل (with Ask both, then its role)',
    when: 'On a part',
    section: 'Label',
    modes: ['normal'],
  },
  {
    id: 'harf',
    keys: ['3'],
    chords: [digit('3')],
    label: 'Label it حرف (with Ask both, then its role)',
    when: 'On a part',
    section: 'Label',
    modes: ['normal'],
  },
  {
    id: 'role',
    keys: ['r'],
    chords: [letter('r')],
    label: 'Role menu',
    when: 'On a part or a group',
    section: 'Label',
    modes: ['normal'],
  },
  {
    id: 'construction',
    keys: ['c'],
    chords: [letter('c')],
    label: 'Construction menu',
    when: 'On a group',
    section: 'Label',
    modes: ['normal'],
  },
  {
    id: 'repeat',
    keys: ['.'],
    chords: [{ key: '.' }, { code: ['Period', 'NumpadDecimal'] }],
    label: 'Repeat the last labelling (type and role, or construction and role) here',
    when: 'Then moves on to the next node that needs it',
    section: 'Label',
    modes: ['normal'],
  },
  // ---- Build
  {
    id: 'split',
    keys: ['s'],
    chords: [letter('s')],
    label: 'Split the word into parts',
    when: 'On a part',
    section: 'Build',
    modes: ['normal'],
  },
  {
    id: 'implied',
    keys: ['o'],
    chords: [letter('o')],
    label: 'Add an implied word after it',
    when: 'On a part',
    section: 'Build',
    modes: ['normal'],
  },
  {
    id: 'relate',
    keys: ['a'],
    chords: [letter('a')],
    label: 'Relate: mark the source, move to the target, then Enter or a',
    when: 'On a part or a group',
    section: 'Build',
    modes: ['normal', 'relate'],
  },
  {
    id: 'visual',
    keys: ['v'],
    chords: [letter('v')],
    label: 'Visual mode: motions extend the selection',
    when: 'v again or Esc leaves',
    section: 'Build',
    modes: ['normal', 'visual'],
  },
  {
    id: 'toggle',
    keys: ['Space'],
    chords: [{ key: ' ' }, { code: ['Space'] }],
    label: 'Add or remove this node (gaps are fine)',
    when: 'Starts visual mode',
    section: 'Build',
    modes: ['normal', 'visual'],
  },
  {
    id: 'group',
    keys: ['g'],
    chords: [letter('g')],
    label: 'Group the selection, then pick its construction and role',
    when: 'In visual mode',
    section: 'Build',
    modes: ['visual'],
  },
  {
    id: 'erase',
    keys: ['x'],
    chords: [letter('x')],
    label:
      'Erase: clear a part’s labels, remove an implied word, ungroup, remove a slot or relation',
    when: 'Undo brings it back',
    section: 'Build',
    modes: ['normal'],
  },
  {
    id: 'collapse',
    keys: ['-'],
    chords: [{ key: '-' }, { code: ['Minus', 'NumpadSubtract'] }],
    label: 'Collapse or expand the group',
    when: 'On a group',
    section: 'Build',
    modes: ['normal'],
  },
  // ---- Word forms: the ṣarf pass (docs/HANDOFF-sarf.md §2d); its keys act in its card
  {
    id: 'sarf',
    keys: ['t'],
    chords: [letter('t')],
    label: 'Word forms: record each word’s form, word by word (t again stops)',
    when: 'Not while the label menu is open',
    section: 'Word forms',
    modes: ['normal', 'form'],
  },
  {
    id: 'formPick',
    keys: ['1–9'],
    chords: ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit),
    label: 'Choose the row’s nth choice (the ṣīgha grid: #1–#9, or 1 then 0–4 for #10–#14)',
    when: 'Choosing the chosen one again clears it',
    section: 'Word forms',
    modes: ['form'],
  },
  {
    id: 'formLeft',
    keys: ['h', '←'],
    chords: [letter('h'), { key: 'ArrowLeft' }],
    label: 'The next choice in the row (in Arabic, to the left)',
    when: 'In a row',
    section: 'Word forms',
    modes: ['form'],
    repeat: true,
  },
  {
    id: 'formRight',
    keys: ['l', '→'],
    chords: [letter('l'), { key: 'ArrowRight' }],
    label: 'The previous choice in the row',
    when: 'In a row',
    section: 'Word forms',
    modes: ['form'],
    repeat: true,
  },
  {
    id: 'formNextRow',
    // Tab moves on by itself (each row is one Tab stop); listed, never matched.
    keys: ['j', '↓', 'Tab'],
    chords: [letter('j'), { key: 'ArrowDown' }],
    label: 'The next row',
    when: 'The ṣīgha grid keeps ↑ ↓ for itself: Tab leaves it',
    section: 'Word forms',
    modes: ['form'],
    repeat: true,
  },
  {
    id: 'formPrevRow',
    keys: ['k', '↑', 'Shift+Tab'],
    chords: [letter('k'), { key: 'ArrowUp' }],
    label: 'The previous row',
    when: 'As the next row',
    section: 'Word forms',
    modes: ['form'],
    repeat: true,
  },
  {
    id: 'formEnter',
    keys: ['Enter'],
    chords: [{ key: 'Enter' }],
    label: 'Choose the focused choice; on a chosen one, the next word',
    when: 'The next word comes up by itself after the last row',
    section: 'Word forms',
    modes: ['form'],
  },
  {
    id: 'formClear',
    keys: ['Delete', 'Backspace'],
    chords: [{ key: 'Delete' }, { key: 'Backspace' }],
    label: 'Clear the row',
    when: 'Undo brings it back',
    section: 'Word forms',
    modes: ['form'],
  },
  {
    id: 'formSkip',
    keys: ['Space'],
    chords: [{ key: ' ' }, { code: ['Space'] }],
    label: 'Skip the word (nothing is recorded)',
    when: 'In a row',
    section: 'Word forms',
    modes: ['form'],
  },
  {
    id: 'formPrevWord',
    keys: ['Shift+Enter', 'PageUp'],
    chords: [{ key: 'Enter', shift: true }, { key: 'PageUp' }],
    label: 'The previous word',
    when: 'Esc stops Word forms',
    section: 'Word forms',
    modes: ['form'],
  },
  // ---- Edit
  {
    id: 'undo',
    keys: ['u', 'Ctrl+Z'],
    chords: [letter('u'), { code: ['KeyZ'], mod: true }],
    label: 'Undo',
    when: 'Anywhere outside a field',
    section: 'Edit',
    modes: [...MOVING, 'form'],
  },
  {
    id: 'redo',
    keys: ['Ctrl+R', 'Ctrl+Shift+Z'],
    chords: [
      { code: ['KeyR'], mod: true },
      { code: ['KeyZ'], mod: true, shift: true },
      { code: ['KeyY'], mod: true },
    ],
    label: 'Redo',
    when: 'Anywhere outside a field',
    section: 'Edit',
    modes: [...MOVING, 'form'],
  },
  // ---- View
  {
    id: 'inspector',
    keys: ['i'],
    chords: [letter('i')],
    label: 'Inspector',
    when: 'On a part or a group',
    section: 'View',
    modes: ['normal'],
  },
  {
    id: 'notes',
    keys: ['m'],
    chords: [letter('m')],
    label: 'Notes for the vocab banks',
    when: 'On a part with a type',
    section: 'View',
    modes: ['normal'],
  },
  {
    id: 'prevSentence',
    keys: ['['],
    chords: [{ key: '[' }, { code: ['BracketLeft'] }],
    label: 'Previous sentence',
    when: 'In a book',
    section: 'View',
    modes: ['normal'],
  },
  {
    id: 'nextSentence',
    keys: [']'],
    chords: [{ key: ']' }, { code: ['BracketRight'] }],
    label: 'Next sentence',
    when: 'In a book',
    section: 'View',
    modes: ['normal'],
  },
  {
    id: 'keys',
    keys: ['?'],
    chords: [
      { key: '?', anyShift: true },
      { code: ['Slash'], shift: true },
    ],
    label: 'This key sheet',
    when: 'Anywhere',
    section: 'View',
    modes: ['normal'],
  },
  {
    id: 'escape',
    keys: ['Esc'],
    chords: [{ key: 'Escape' }],
    label:
      'Close the menu → end Word forms → leave visual, relate, fill or hints → clear the selection',
    when: 'During the auto-advance it only cancels the advance',
    section: 'View',
    modes: ['normal', 'visual', 'relate', 'fill', 'hints', 'form'],
  },
  // ---- Lists: the same keys outside the diagram (never while typing in a field)
  {
    id: 'listLeft',
    keys: ['h', '←'],
    chords: [letter('h'), { key: 'ArrowLeft' }],
    label: 'Previous square or tab',
    when: 'Contents panel squares, tabs, the particles grid',
    section: 'Contents, vocab and terms',
    modes: ['list'],
    repeat: true,
  },
  {
    id: 'listRight',
    keys: ['l', '→'],
    chords: [letter('l'), { key: 'ArrowRight' }],
    label: 'Next square or tab',
    when: 'Contents panel squares, tabs, the particles grid',
    section: 'Contents, vocab and terms',
    modes: ['list'],
    repeat: true,
  },
  {
    id: 'listUp',
    keys: ['k', '↑'],
    chords: [letter('k'), { key: 'ArrowUp' }],
    label: 'The square or row above (from the first result: back to the search)',
    when: 'Squares, books, vocab entries, terms',
    section: 'Contents, vocab and terms',
    modes: ['list'],
    repeat: true,
  },
  {
    id: 'listDown',
    keys: ['j', '↓'],
    chords: [letter('j'), { key: 'ArrowDown' }],
    label: 'The square or row below; ↓ from a search goes into its results',
    when: 'Squares, books, vocab entries, terms',
    section: 'Contents, vocab and terms',
    modes: ['list'],
    repeat: true,
  },
  {
    id: 'listFirst',
    keys: ['Home'],
    chords: [{ key: 'Home' }],
    label: 'First square, tab or row',
    when: 'In a list',
    section: 'Contents, vocab and terms',
    modes: ['list'],
  },
  {
    id: 'listLast',
    keys: ['End'],
    chords: [{ key: 'End' }],
    label: 'Last square, tab or row',
    when: 'In a list',
    section: 'Contents, vocab and terms',
    modes: ['list'],
  },
  {
    id: 'listOpen',
    keys: ['Enter'],
    chords: [{ key: 'Enter' }],
    label: 'Open the focused sentence, book, tab or entry',
    when: 'In a list',
    section: 'Contents, vocab and terms',
    modes: ['list'],
  },
  {
    id: 'search',
    keys: ['/'],
    chords: [{ key: '/' }, { code: ['Slash'] }],
    label: 'Go to the search',
    when: 'Vocab bank and My terms, from anywhere on the page',
    section: 'Contents, vocab and terms',
    modes: ['list'],
  },
  {
    id: 'listEscape',
    keys: ['Esc'],
    chords: [{ key: 'Escape' }],
    label:
      'In a search: clear it, then leave it for the list. In a field: leave it. In a panel, card or menu: close it; focus goes back to what opened it',
    when: 'Everywhere outside the diagram',
    section: 'Contents, vocab and terms',
    modes: ['list'],
  },
  // ---- The Grammar map page (docs/HANDOFF-grammar-search.md §7). `grammar`: outside a field;
  // `grammarField`: in its search field or its "Can …?" field.
  {
    id: 'graphSearch',
    keys: ['/'],
    chords: [{ key: '/' }, { code: ['Slash'] }],
    label: 'Focus the search',
    when: 'Anywhere on the Grammar map outside a field',
    section: 'Grammar map',
    modes: ['grammar'],
  },
  {
    id: 'graphAsk',
    keys: ['c'],
    chords: [letter('c')],
    label: 'The “Can …?” field',
    when: 'In a term’s links (focus view)',
    section: 'Grammar map',
    modes: ['grammar'],
  },
  {
    id: 'graphLinks',
    keys: ['f'],
    chords: [letter('f')],
    label: 'Show its links: what uses it and what can fill it',
    when: 'A node hovered or focused (map, overview, construction)',
    section: 'Grammar map',
    modes: ['grammar'],
  },
  {
    id: 'graphActivate',
    keys: ['Enter', 'Space'],
    chords: [{ key: 'Enter' }, { key: ' ' }, { code: ['Space'] }],
    label: 'In a term’s links: walk to it (a toggle: open or close it). Elsewhere: as a click',
    when: 'A node focused',
    section: 'Grammar map',
    modes: ['grammar'],
  },
  {
    id: 'graphEscape',
    keys: ['Esc'],
    chords: [{ key: 'Escape' }],
    label: 'Leave full screen → drop the answer → leave the term’s links',
    when: 'Outside a field',
    section: 'Grammar map',
    modes: ['grammar'],
  },
  {
    // The browser's own Back and Forward (no chord here: Alt never matches a shortcut).
    id: 'graphHistory',
    keys: ['Alt+←', 'Alt+→'],
    chords: [],
    label: 'Back or forward one walk',
    when: 'Anywhere',
    section: 'Grammar map',
    modes: ['grammar'],
  },
  {
    id: 'graphDown',
    keys: ['↓', 'Ctrl+J', 'Ctrl+N'],
    chords: [{ key: 'ArrowDown' }, { code: ['KeyJ', 'KeyN'], mod: true }],
    label: 'Move the highlight down',
    when: 'In a search field',
    section: 'Grammar map',
    modes: ['grammarField'],
    repeat: true,
  },
  {
    id: 'graphUp',
    keys: ['↑', 'Ctrl+K', 'Ctrl+P'],
    chords: [{ key: 'ArrowUp' }, { code: ['KeyK', 'KeyP'], mod: true }],
    label: 'Move the highlight up',
    when: 'In a search field',
    section: 'Grammar map',
    modes: ['grammarField'],
    repeat: true,
  },
  {
    id: 'graphPickDigit',
    keys: ['1–9'],
    chords: ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit),
    label: 'Pick that result',
    when: 'In a search field with results (3 and 7 type once a query has begun)',
    section: 'Grammar map',
    modes: ['grammarField'],
  },
  {
    id: 'graphPick',
    keys: ['Enter'],
    chords: [{ key: 'Enter' }],
    label: 'Pick the highlighted result',
    when: 'In a search field',
    section: 'Grammar map',
    modes: ['grammarField'],
  },
  {
    id: 'graphToAsk',
    keys: ['Tab'],
    chords: [{ key: 'Tab' }],
    label: 'Go to the “Can …?” field',
    when: 'In the search field, a term picked',
    section: 'Grammar map',
    modes: ['grammarField'],
  },
  {
    id: 'graphFieldEscape',
    keys: ['Esc'],
    chords: [{ key: 'Escape' }],
    label: 'Clear the text → close the list → leave the field',
    when: 'In a search field',
    section: 'Grammar map',
    modes: ['grammarField'],
  },
  {
    id: 'graphDrop',
    keys: ['Backspace'],
    chords: [{ key: 'Backspace' }],
    label: 'Drop the term, back to where you came from',
    when: 'In the empty search field, a term picked',
    section: 'Grammar map',
    modes: ['grammarField'],
  },
];

export const SECTIONS: readonly Section[] = [
  'Move',
  'Label',
  'Build',
  'Word forms',
  'Edit',
  'View',
  'Contents, vocab and terms',
  'Grammar map',
];

const BY_ID = new Map(KEYMAP.map((k) => [k.id, k]));
export const keyDef = (id: KeyId) => BY_ID.get(id) as KeyDef;

/** The parts of a KeyboardEvent the matcher reads. */
export interface KeyLike {
  key: string;
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

export function chordMatches(c: Chord, e: KeyLike): boolean {
  if (e.altKey) return false;
  if (!!c.mod !== (e.ctrlKey || e.metaKey)) return false;
  const shift = c.shift ?? false;
  if (c.code?.includes(e.code) && shift === e.shiftKey) return true;
  if (c.key !== undefined && e.key === c.key && (c.anyShift || shift === e.shiftKey)) return true;
  return false;
}

/** The shortcut this key press means in this mode, if any. */
export function matchKey(e: KeyLike, mode: Mode): KeyDef | undefined {
  return KEYMAP.find((k) => k.modes.includes(mode) && k.chords.some((c) => chordMatches(c, e)));
}

const ARIA: Record<string, string> = {
  '←': 'ArrowLeft',
  '→': 'ArrowRight',
  '↑': 'ArrowUp',
  '↓': 'ArrowDown',
  Esc: 'Escape',
  Ctrl: 'Control',
};

/** `aria-keyshortcuts` for a shortcut: "H ArrowLeft", "Control+Z". */
export function ariaKeys(id: KeyId): string {
  return keyDef(id)
    .keys.map((k) =>
      k
        .split('+')
        .map((p) => ARIA[p] ?? (p.length === 1 ? p.toUpperCase() : p))
        .join('+'),
    )
    .join(' ');
}

/** Where a list key moves (squares, tabs, rows), or null when it isn't one. */
export type ListMotion = 'left' | 'right' | 'up' | 'down' | 'first' | 'last';
const LIST_MOTIONS: Partial<Record<KeyId, ListMotion>> = {
  listLeft: 'left',
  listRight: 'right',
  listUp: 'up',
  listDown: 'down',
  listFirst: 'first',
  listLast: 'last',
};
/** `inField`: in a text field letters type and ← → Home End move the caret, so only ↑ ↓ move. */
export function listMotion(e: KeyLike, inField = false): ListMotion | null {
  if (inField && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return null;
  const def = matchKey(e, 'list');
  return def ? (LIST_MOTIONS[def.id] ?? null) : null;
}

/** Hint letters for a jump, as physical keys (the letter on a QWERTY key). */
export function hintChar(e: KeyLike): string | null {
  if (e.altKey || e.ctrlKey || e.metaKey) return null;
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3).toLowerCase();
  if (e.code === 'Semicolon') return ';';
  return null;
}

/** What the cursor is on, for the which-key line. `sentence`: the sentence's own group, still
 * needing its construction or role. */
export type CursorKind =
  | 'none'
  | 'part'
  | 'labelledPart'
  | 'implicit'
  | 'group'
  | 'sentence'
  | 'hole'
  | 'arc';

export interface WhichKey {
  keys: readonly string[];
  label: string;
}

const w = (id: KeyId, label: string, keys?: readonly string[]): WhichKey => ({
  keys: keys ?? keyDef(id).keys.slice(0, 1),
  label,
});

/** The keys that apply right now, which-key style, for the hint line under the card. */
export function whichKeys(mode: Mode, cursor: CursorKind): WhichKey[] {
  switch (mode) {
    case 'hints':
      return [
        { keys: ['a', 's', 'd'], label: 'type the letters on a node' },
        w('escape', 'cancel'),
      ];
    case 'visual':
      return [
        { keys: ['h', 'l', 'w', 'b'], label: 'extend' },
        w('toggle', 'add or remove'),
        w('group', 'group them'),
        w('escape', 'leave'),
      ];
    case 'relate':
      return [
        { keys: ['h', 'l', 'j', 'k', 'f'], label: 'move to the target' },
        w('enter', 'relate to it'),
        w('escape', 'cancel'),
      ];
    case 'fill':
      return [
        { keys: ['h', 'l', 'j', 'k', 'f'], label: 'move to what fills it' },
        w('enter', 'fill the slot'),
        w('escape', 'cancel'),
      ];
    case 'form':
      // docs/HANDOFF-sarf.md §2e: "Pick its form: 1–9, Tab next row, Enter next word, Space
      // skip, Esc stop." (the editor says "Pick its form:" before them).
      return [
        w('formPick', ''),
        { keys: ['Tab'], label: 'next row' },
        w('formEnter', 'next word'),
        w('formSkip', 'skip'),
        w('escape', 'stop'),
      ];
    case 'normal':
      break;
  }
  const keys = w('keys', 'keys');
  switch (cursor) {
    case 'none':
      return [w('nextTodo', 'next to label'), w('jump', 'jump'), w('first', 'first word'), keys];
    case 'part':
      return [
        w('enter', 'label'),
        w('role', 'role'),
        w('split', 'split'),
        w('implied', 'implied word'),
        w('relate', 'relate'),
        w('visual', 'select'),
        keys,
      ];
    case 'labelledPart':
      return [
        { keys: ['1', '2', '3'], label: 'type' },
        w('role', 'role'),
        w('nextTodo', 'next to label'),
        w('visual', 'select'),
        w('relate', 'relate'),
        w('erase', 'clear'),
        keys,
      ];
    case 'implicit':
      return [
        w('enter', 'label'),
        w('role', 'role'),
        w('erase', 'remove'),
        w('visual', 'select'),
        keys,
      ];
    case 'group':
      return [
        w('enter', 'construction'),
        w('role', 'role'),
        w('up', 'into it'),
        w('visual', 'select'),
        w('collapse', 'collapse'),
        w('erase', 'ungroup'),
        keys,
      ];
    case 'sentence':
      return [
        w('enter', 'label the sentence'),
        w('up', 'into it'),
        w('jump', 'jump to a word'),
        keys,
      ];
    case 'hole':
      return [w('enter', 'fill it'), w('erase', 'remove the slot'), keys];
    case 'arc':
      return [w('erase', 'remove the relation'), w('nextTodo', 'next to label'), keys];
  }
}

/** Which menu is up (a sheet on a phone, a popover elsewhere), for the hint line on touch. */
export type MenuUp =
  | 'label'
  | 'type'
  | 'role'
  | 'construction'
  | 'groupRole'
  | 'split'
  | 'relation'
  | 'preset'
  | 'implicit'
  | null;

/** The editor's state as the hint line on touch reads it (docs/HANDOFF-mobile.md §4i). */
export interface TapHintState {
  menu: MenuUp;
  /** The type step's part can be split (two or more letters): the step offers it. */
  canSplit: boolean;
  mode: Mode;
  /** Picking words for a group (the Group tool waiting, or visual), and how many so far. */
  picking: boolean;
  picks: number;
  /** A one-shot tool waiting for its tap. */
  tool: string;
  overview: boolean;
  complete: boolean;
  /** No part has a type or a role yet. */
  nothingLabelled: boolean;
  /** Every part has a type and a role, the sentence isn't complete. */
  allLabelled: boolean;
  cursor: CursorKind;
  /** The ṣarf pass: on a word, or just through every word (docs/HANDOFF-sarf.md §2e). */
  pass?: 'on' | 'done' | null;
}

/**
 * The hint line on touch, at any width (§2b.3, §4i): the same conditions as the keys' line, in
 * taps. The first that applies. Relate and fill name a word, so the editor words those itself.
 * The app never parses, so no hint names an answer.
 */
export function tapHint(s: TapHintState): string {
  if (s.pass === 'on') return 'Tap its form, or Skip.';
  switch (s.menu) {
    case 'label':
      return s.canSplit
        ? 'Tap its role or its type (or both), or split it into parts.'
        : 'Tap its role or its type, or Leave out.';
    case 'type':
      return s.canSplit ? 'Tap its type, or split it into parts.' : 'Tap its type.';
    case 'role':
      return 'Tap a role, or tap the search to type one.';
    case 'construction':
      return 'Tap what the group is: the best fit is first.';
    case 'groupRole':
      return 'Tap the group’s role.';
    case 'split':
      return 'Tap the first letter of a part, then its last.';
    case 'relation':
      return 'Tap the relation, or tap the search to type one.';
    case 'preset':
      return 'Tap a preset for the picked words.';
    case 'implicit':
      return 'Tap the implied word, or tap the search to type its text.';
    case null:
      break;
  }
  if (s.pass === 'done') return 'Word forms: done.';
  if (s.picking) {
    return s.picks < 2 ? 'Tap the words that go together.' : 'Tap Group them, or tap more words.';
  }
  switch (s.tool) {
    case 'split':
      return 'Split: tap a word to cut it into parts. Tap Split again to cancel.';
    case 'relate':
      return 'Relate: tap a part or group, then the one it relates to.';
    case 'implicit':
      return 'Implicit: tap a word to add an implied word after it.';
    case 'erase':
      return 'Erase: tap what to clear or remove. Undo brings it back.';
  }
  if (s.overview) return 'Tap a word to zoom back to it.';
  if (s.complete) return 'Complete ✓ Next › opens the next sentence.';
  if (s.nothingLabelled) {
    return 'Tap a dashed word to label it. Press and hold a word to pick words for a group.';
  }
  if (s.mode === 'normal' && s.cursor === 'sentence') {
    return 'Grouping done? Tap the sentence’s label. More to group? Tap Group.';
  }
  if (s.allLabelled) return 'All parts labelled. Tap Group, then the words that go together.';
  return 'Tap a word to label it; the next one comes up by itself.';
}

/**
 * What a finger does in the editor (docs/HANDOFF-mobile.md §4), for How it works and the `?` sheet
 * on touch, where it comes before the keys ("With a keyboard"). `phone`: only on a phone (the
 * magnifier, the sheets, ⋯); an iPad keeps the wide toolbar and popovers.
 */
export const TAPS: readonly { tap: string; does: string; phone?: boolean }[] = [
  {
    tap: 'Tap a dashed word',
    does: 'Label it: its role or its type, as the book writes one; the next word comes up by itself.',
  },
  { tap: 'Tap a role', does: 'Change it. A tap on a labelled word moves the cursor there.' },
  {
    tap: 'Tap a labelled word again',
    does: 'Its label menu: change the label, or add the other half (its role, or its type).',
  },
  {
    tap: 'Split the word into parts',
    does: 'In the label menu, or Split, then the word: tap the first letter of a part, then its last, and Make part.',
  },
  {
    tap: 'Press and hold a word, let go',
    does: 'Pick words for a group (Group does it too): tap the others, then Group them.',
  },
  { tap: 'Press and hold a word, drag', does: 'Move it into the group under your finger.' },
  { tap: 'Tap a group’s label', does: 'Change what the group is, or its role.' },
  {
    tap: 'Word forms',
    does: 'Each word’s form, word by word (tense, ṣīgha, number…): tap it, or Skip; the next word comes up by itself. In ⋯ on a phone, in the toolbar on a tablet.',
  },
  { tap: 'Relate, then two words', does: 'Draw a relation from the first to the second.' },
  { tap: 'Implicit, then a word', does: 'Add an implied word after it.' },
  {
    tap: 'Erase, then what to clear',
    does: 'A part’s labels, an implied word, a group, a slot or a relation. Undo brings it back.',
  },
  {
    tap: 'The magnifier',
    does: 'The whole sentence at once; tap a word to zoom back to it.',
    phone: true,
  },
  { tap: '×, a drag down, or Back', does: 'Close a sheet.', phone: true },
  { tap: '‹ ›, and the title', does: 'The sentence before or after; the title opens Contents.' },
  {
    tap: '⋯',
    does: 'Notes, Inspector, Relations, Export, the Library, How it works and Settings.',
    phone: true,
  },
];
