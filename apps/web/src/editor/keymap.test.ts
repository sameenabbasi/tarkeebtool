import { describe, expect, it } from 'vitest';
import {
  ariaKeys,
  chordMatches,
  hintChar,
  KEYMAP,
  type KeyLike,
  listMotion,
  type Mode,
  matchKey,
  SECTIONS,
  type TapHintState,
  tapHint,
  whichKeys,
} from './keymap.ts';

const press = (code: string, key: string, mods: Partial<KeyLike> = {}): KeyLike => ({
  code,
  key,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
});
const id = (e: KeyLike, mode: Mode = 'normal') => matchKey(e, mode)?.id;

describe('keymap', () => {
  it('lists every shortcut once, with keys, a label and a section', () => {
    const ids = KEYMAP.map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const k of KEYMAP) {
      expect(k.keys.length).toBeGreaterThan(0);
      expect(k.label).toBeTruthy();
      expect(SECTIONS).toContain(k.section);
      expect(k.modes.length).toBeGreaterThan(0);
    }
  });

  it('no two shortcuts answer the same key press in the same mode', () => {
    const probes = [
      ...'abcdefghijklmnopqrstuvwxyz'.split('').map((c) => press(`Key${c.toUpperCase()}`, c)),
      ...'0123456789'.split('').map((d) => press(`Digit${d}`, d)),
      press('ArrowLeft', 'ArrowLeft'),
      press('ArrowLeft', 'ArrowLeft', { shiftKey: true }),
      press('Enter', 'Enter'),
      press('Space', ' '),
      press('Escape', 'Escape'),
      press('KeyZ', 'z', { ctrlKey: true }),
      press('KeyR', 'r', { ctrlKey: true }),
      press('Slash', '/'),
      press('Home', 'Home'),
      press('End', 'End'),
      press('ArrowDown', 'ArrowDown'),
      press('ArrowUp', 'ArrowUp'),
      press('KeyJ', 'j', { ctrlKey: true }),
      press('Tab', 'Tab'),
      press('Backspace', 'Backspace'),
      press('Delete', 'Delete'),
      press('Enter', 'Enter', { shiftKey: true }),
      press('PageUp', 'PageUp'),
    ];
    const modes: Mode[] = ['normal', 'visual', 'relate', 'fill', 'hints', 'form', 'list'];
    for (const mode of [...modes, 'grammar', 'grammarField'] as Mode[]) {
      for (const e of probes) {
        const hits = KEYMAP.filter(
          (k) => k.modes.includes(mode) && k.chords.some((c) => chordMatches(c, e)),
        );
        expect(hits.length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('list keys: the same motions outside the diagram, ↑ ↓ only in a field', () => {
    expect(listMotion(press('KeyJ', 'j'))).toBe('down');
    expect(listMotion(press('KeyH', 'ا'))).toBe('left'); // Arabic layout
    expect(listMotion(press('ArrowUp', 'ArrowUp'))).toBe('up');
    expect(listMotion(press('End', 'End'))).toBe('last');
    expect(listMotion(press('Enter', 'Enter'))).toBeNull(); // open, not a motion
    expect(listMotion(press('KeyX', 'x'))).toBeNull();
    expect(listMotion(press('KeyJ', 'j'), true)).toBeNull();
    expect(listMotion(press('ArrowLeft', 'ArrowLeft'), true)).toBeNull();
    expect(listMotion(press('ArrowDown', 'ArrowDown'), true)).toBe('down');
    expect(id(press('Slash', '/'), 'list')).toBe('search');
    expect(id(press('Slash', 'ظ'), 'list')).toBe('search');
    // The editor's modes never see them.
    expect(id(press('Slash', '/'))).toBeUndefined();
    expect(SECTIONS).toContain('Contents, vocab and terms');
  });

  it('the Grammar map: page keys outside a field, search keys in one (by physical key)', () => {
    expect(id(press('Slash', '/'), 'grammar')).toBe('graphSearch');
    expect(id(press('KeyC', 'ؤ'), 'grammar')).toBe('graphAsk'); // Arabic layout
    expect(id(press('KeyF', 'ب'), 'grammar')).toBe('graphLinks');
    expect(id(press('Escape', 'Escape'), 'grammar')).toBe('graphEscape');
    expect(id(press('KeyF', 'f'), 'grammarField')).toBeUndefined(); // letters type
    expect(id(press('Digit3', '٣'), 'grammarField')).toBe('graphPickDigit');
    expect(id(press('KeyN', 'n', { ctrlKey: true }), 'grammarField')).toBe('graphDown');
    expect(id(press('KeyP', 'p', { ctrlKey: true }), 'grammarField')).toBe('graphUp');
    expect(id(press('Escape', 'Escape'), 'grammarField')).toBe('graphFieldEscape');
    expect(id(press('Backspace', 'Backspace'), 'grammarField')).toBe('graphDrop');
    // The editor never sees them.
    expect(id(press('KeyC', 'c'))).toBe('construction');
    expect(SECTIONS.at(-1)).toBe('Grammar map');
  });

  it('matches letters and digits by physical key, so an Arabic layout works', () => {
    // With the Arabic layout, the H key types ا and the S key types س.
    expect(id(press('KeyH', 'ا'))).toBe('left');
    expect(id(press('KeyS', 'س'))).toBe('split');
    expect(id(press('Digit2', '٢'))).toBe('fiil');
    expect(id(press('Numpad3', '3'))).toBe('harf');
    // Symbols: their character, or their usual key (the . key types ز in Arabic).
    expect(id(press('Period', 'ز'))).toBe('repeat');
    expect(id(press('BracketRight', 'د'))).toBe('nextSentence');
    expect(id(press('Digit4', '$', { shiftKey: true }))).toBe('last');
    expect(id(press('Slash', '؟', { shiftKey: true }))).toBe('keys');
  });

  it('Shift and Ctrl change the meaning; Alt never matches', () => {
    expect(id(press('KeyN', 'n'))).toBe('nextTodo');
    expect(id(press('KeyN', 'N', { shiftKey: true }))).toBe('prevTodo');
    expect(id(press('KeyR', 'r'))).toBe('role');
    expect(id(press('KeyR', 'r', { ctrlKey: true }))).toBe('redo');
    expect(id(press('KeyR', 'r', { metaKey: true }))).toBe('redo');
    expect(id(press('KeyZ', 'z', { ctrlKey: true }))).toBe('undo');
    expect(id(press('KeyZ', 'Z', { ctrlKey: true, shiftKey: true }))).toBe('redo');
    expect(id(press('KeyU', 'u'))).toBe('undo');
    expect(id(press('ArrowLeft', 'ArrowLeft', { shiftKey: true }))).toBe('extendLeft');
    expect(id(press('KeyH', 'h', { altKey: true }))).toBeUndefined();
  });

  it('keys belong to their modes', () => {
    expect(id(press('KeyG', 'g'), 'normal')).toBeUndefined();
    expect(id(press('KeyG', 'g'), 'visual')).toBe('group');
    expect(id(press('KeyS', 's'), 'visual')).toBeUndefined();
    expect(id(press('KeyA', 'a'), 'relate')).toBe('relate');
    expect(id(press('KeyH', 'h'), 'hints')).toBeUndefined();
    expect(id(press('Escape', 'Escape'), 'hints')).toBe('escape');
    expect(id(press('KeyH', 'h'), 'fill')).toBe('left');
  });

  it('t starts the ṣarf pass in Normal mode and stops it in its own; f stays the hints key', () => {
    const t = press('KeyT', 't');
    expect(id(t, 'normal')).toBe('sarf');
    expect(id(t, 'form')).toBe('sarf');
    for (const m of ['visual', 'relate', 'fill', 'hints', 'list'] as Mode[])
      expect(id(t, m)).toBeUndefined();
    // An Arabic layout types ف on the same key: it is still t.
    expect(id(press('KeyT', 'ف'), 'normal')).toBe('sarf');
    expect(id(press('KeyF', 'f'), 'normal')).toBe('jump');
    expect(ariaKeys('sarf')).toBe('T');
  });

  it("the pass's keys (§2d) live in its own mode and section", () => {
    expect(id(press('Digit3', '3'), 'form')).toBe('formPick');
    expect(id(press('Digit3', '3'), 'normal')).toBe('harf');
    expect(id(press('Numpad9', '9'), 'form')).toBe('formPick');
    expect(id(press('Digit0', '0'), 'form')).toBeUndefined();
    expect(id(press('ArrowLeft', 'ArrowLeft'), 'form')).toBe('formLeft');
    expect(id(press('KeyL', 'l'), 'form')).toBe('formRight');
    expect(id(press('KeyJ', 'j'), 'form')).toBe('formNextRow');
    expect(id(press('ArrowUp', 'ArrowUp'), 'form')).toBe('formPrevRow');
    expect(id(press('Enter', 'Enter'), 'form')).toBe('formEnter');
    expect(id(press('Enter', 'Enter', { shiftKey: true }), 'form')).toBe('formPrevWord');
    expect(id(press('PageUp', 'PageUp'), 'form')).toBe('formPrevWord');
    expect(id(press('Space', ' '), 'form')).toBe('formSkip');
    expect(id(press('Delete', 'Delete'), 'form')).toBe('formClear');
    expect(id(press('Backspace', 'Backspace'), 'form')).toBe('formClear');
    expect(id(press('Escape', 'Escape'), 'form')).toBe('escape');
    // Only Ctrl/⌘ undo and redo reach through the card; a plain u is not one of its keys.
    expect(id(press('KeyZ', 'z', { ctrlKey: true }), 'form')).toBe('undo');
    expect(id(press('KeyR', 'r', { metaKey: true }), 'form')).toBe('redo');
    expect(id(press('KeyS', 's'), 'form')).toBeUndefined();
    expect(id(press('KeyI', 'i'), 'form')).toBeUndefined();
    const section = KEYMAP.filter((k) => k.section === 'Word forms').map((k) => k.id);
    expect(section[0]).toBe('sarf');
    expect(section).toContain('formSkip');
  });

  it('writes aria-keyshortcuts and reads hint letters', () => {
    expect(ariaKeys('left')).toBe('H ArrowLeft');
    expect(ariaKeys('undo')).toBe('U Control+Z');
    expect(ariaKeys('escape')).toBe('Escape');
    expect(ariaKeys('redo')).toBe('Control+R Control+Shift+Z');
    expect(hintChar(press('KeyD', 'd', { metaKey: true }))).toBeNull();
    expect(hintChar(press('KeyD', 'ي'))).toBe('d');
    expect(hintChar(press('Semicolon', 'ك'))).toBe(';');
    expect(hintChar(press('Digit1', '1'))).toBeNull();
  });

  it('the which-key line names the keys that apply to the cursor', () => {
    const labels = (m: Mode, c: Parameters<typeof whichKeys>[1]) =>
      whichKeys(m, c).map((x) => `${x.keys[0]} ${x.label}`);
    expect(labels('normal', 'part')).toEqual([
      'Enter label',
      'r role',
      's split',
      'o implied word',
      'a relate',
      'v select',
      '? keys',
    ]);
    expect(labels('normal', 'none')).toContain('0 first word');
    expect(labels('normal', 'labelledPart')).toContain('x clear');
    expect(labels('normal', 'implicit')).toContain('x remove');
    expect(labels('normal', 'hole')).toContain('Enter fill it');
    expect(labels('normal', 'arc')).toContain('x remove the relation');
    expect(labels('hints', 'part')).toContain('Esc cancel');
    expect(labels('relate', 'part')).toContain('Enter relate to it');
    expect(labels('visual', 'part')).toContain('g group them');
    expect(labels('normal', 'group')).toContain('Enter construction');
    expect(labels('normal', 'sentence')[0]).toBe('Enter label the sentence');
    expect(labels('fill', 'part')).toContain('Enter fill the slot');
    // §2e: "Pick its form: 1–9, Tab next row, Enter next word, Space skip, Esc stop."
    expect(labels('form', 'labelledPart')).toEqual([
      '1–9 ',
      'Tab next row',
      'Enter next word',
      'Space skip',
      'Esc stop',
    ]);
  });
});

describe('tapHint (the hint line on touch, mobile §4i)', () => {
  const base: TapHintState = {
    menu: null,
    canSplit: false,
    mode: 'normal',
    picking: false,
    picks: 0,
    tool: 'select',
    overview: false,
    complete: false,
    nothingLabelled: false,
    allLabelled: false,
    cursor: 'none',
  };
  const say = (patch: Partial<TapHintState>) => tapHint({ ...base, ...patch });

  it('speaks the menu that is up first', () => {
    expect(say({ menu: 'label', canSplit: true })).toMatch(/role or its type .*split it/);
    expect(say({ menu: 'label' })).toMatch(/role or its type, or Leave out/);
    expect(say({ menu: 'type', canSplit: true })).toBe('Tap its type, or split it into parts.');
    expect(say({ menu: 'type' })).toBe('Tap its type.');
    expect(say({ menu: 'role', nothingLabelled: true })).toBe(
      'Tap a role, or tap the search to type one.',
    );
    expect(say({ menu: 'construction' })).toBe('Tap what the group is: the best fit is first.');
    expect(say({ menu: 'groupRole' })).toBe('Tap the group’s role.');
    expect(say({ menu: 'split' })).toBe('Tap the first letter of a part, then its last.');
    expect(say({ menu: 'preset' })).toBe('Tap a preset for the picked words.');
  });

  it('distinguishes choosing a target for a tool from choosing in its menu', () => {
    expect(say({ tool: 'relate' })).toContain('then the one it relates to');
    expect(say({ tool: 'relate', menu: 'relation' })).toContain('Tap the relation');
    expect(say({ tool: 'implicit' })).toContain('add an implied word after it');
    expect(say({ tool: 'implicit', menu: 'implicit' })).toContain('Tap the implied word');
  });

  it('then picking, by how many are picked', () => {
    expect(say({ picking: true, picks: 1 })).toBe('Tap the words that go together.');
    expect(say({ picking: true, picks: 2 })).toBe('Tap Group them, or tap more words.');
  });

  it('then the overview, completion and where the labelling stands', () => {
    expect(say({ overview: true, complete: true })).toBe('Tap a word to zoom back to it.');
    expect(say({ complete: true })).toBe('Complete ✓ Next › opens the next sentence.');
    expect(say({ nothingLabelled: true })).toMatch(/^Tap a dashed word to label it\./);
    expect(say({ cursor: 'sentence', allLabelled: true })).toBe(
      'Grouping done? Tap the sentence’s label. More to group? Tap Group.',
    );
    expect(say({ allLabelled: true })).toBe(
      'All parts labelled. Tap Group, then the words that go together.',
    );
    expect(say({})).toBe('Tap a word to label it; the next one comes up by itself.');
  });

  it('the ṣarf pass first while it runs, then once it is through (§2e)', () => {
    expect(say({ pass: 'on', menu: 'role' })).toBe('Tap its form, or Skip.');
    expect(say({ pass: 'done', complete: true })).toBe('Word forms: done.');
    expect(say({ pass: 'done', menu: 'type' })).toBe('Tap its type.');
  });

  it('never names a key', () => {
    const states: Partial<TapHintState>[] = [
      { menu: 'type' },
      { menu: 'role' },
      { picking: true },
      { tool: 'split' },
      { tool: 'erase' },
      { cursor: 'sentence' },
      { pass: 'on' },
      { pass: 'done' },
      {},
    ];
    for (const st of states) expect(say(st)).not.toMatch(/\b(Enter|Esc|key|press [a-z])\b/i);
  });
});
