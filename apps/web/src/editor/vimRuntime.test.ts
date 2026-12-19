import {
  type AnalysisDoc,
  addImplicitOps,
  type Measure,
  newDoc,
  newId,
  type Op,
  partOf,
  scene,
} from '@tarkeeb/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { examples } from '../app/examples.ts';
import { ADVANCE_PAUSE, DUR } from '../ui/motion.ts';
import { ALL_LABELLED } from './label/labelFlow.ts';
import { dispatch, resetFlow, useFlow } from './label/runtime.ts';
import { buildNav } from './nav.ts';
import { dispatchPass, passOn, resetPass, usePass } from './sarf/passRuntime.ts';
import { currentView, loadDoc, useDoc, useUi } from './store.ts';
import {
  activate,
  cancelGroupAdvance,
  cancelMode,
  cursorFollowsFocus,
  dismissMenus,
  eraseAt,
  focusHome,
  focusNode,
  groupAdvancing,
  groupLabelled,
  holdToPick,
  type KeyContext,
  makeGroup,
  menuOpen,
  menuOpenedFrom,
  moveCursor,
  navGraph,
  onEditorKey,
  partLabelled,
  runKey,
  setNavGraph,
  toolbarTool,
  wantNext,
} from './vimRuntime.ts';

// ex01: قَرَأَ الطَّالِبُ كِتَابَ النَّحْوِ. The last two words form the object group.
const verb = 'ex01:n1';
const subject = 'ex01:n2';
const book = 'ex01:n3';
const grammar = 'ex01:n4';
const object = 'ex01:n5';
const sentence = 'ex01:n8';
const ui = useUi.getState;
const flow = useFlow.getState;
const view = () => {
  const v = currentView();
  if (!v) throw new Error('No sentence loaded');
  return v;
};
const apply = (op: Op | null) => expect(useDoc.getState().apply(op)).toBe(true);
const measure: Measure = {
  sentence: (s) => s.length * 12,
  typeChip: (s) => s.length * 7,
  roleChip: (s) => s.length * 8,
  label: (s) => s.length * 7,
};
function layout() {
  const v = view();
  const graph = buildNav(
    scene(v.doc, measure, v, { relations: 'all', collapsed: ui().collapsed }),
    v,
  );
  setNavGraph(graph);
  return graph.order;
}

function button(key?: string, parent = document.body) {
  const el = document.createElement('button');
  if (key) el.dataset.nav = key;
  parent.append(el);
  return el;
}

const ctx: KeyContext = { goPrev: null, goNext: null };
const onKey = (e: KeyboardEvent) => onEditorKey(e, ctx);
/** Dispatch a physical key through the window handler. Returns whether the editor claimed it. */
function press(key: string, extra: KeyboardEventInit = {}, target: EventTarget = document.body) {
  const code = /^[a-z]$/.test(key)
    ? `Key${key.toUpperCase()}`
    : /^\d$/.test(key)
      ? `Digit${key}`
      : key;
  const event = new KeyboardEvent('keydown', {
    key,
    code,
    bubbles: true,
    cancelable: true,
    ...extra,
  });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

beforeEach(() => {
  vi.useFakeTimers();
  loadDoc(null, examples.ex01 as AnalysisDoc);
  layout();
  window.addEventListener('keydown', onKey);
});
afterEach(() => {
  window.removeEventListener('keydown', onKey);
  cancelGroupAdvance();
  resetPass();
  resetFlow();
  useFlow.setState(useFlow.getInitialState());
  useUi.setState(useUi.getInitialState());
  useDoc.setState(useDoc.getInitialState());
  setNavGraph(null);
  menuOpenedFrom(null);
  document.body.replaceChildren();
  document.dispatchEvent(new Event('pointerdown'));
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the keyboard cursor', () => {
  it('moves focus in RTL, remembers the child on descent, and stops at the edge', () => {
    const tile = button(grammar);
    const bracket = button(object);
    press('$');
    expect(document.activeElement).toBe(tile);
    press('j');
    expect(document.activeElement).toBe(bracket);
    press('ArrowUp');
    expect(document.activeElement).toBe(tile);
    press('ArrowRight');
    expect(ui().selected).toBe(book);
    press('ا', { code: 'KeyH', repeat: true });
    expect(ui().selected).toBe(grammar);
    press('h');
    expect(ui().selected).toBe(grammar);
  });

  it('scrolls into view vertically but leaves horizontal scrolling to the diagram', () => {
    const box = document.createElement('div');
    box.dataset.diagramScroller = '';
    document.body.append(box);
    box.scrollLeft = -40;
    const tile = button(verb, box);
    tile.scrollIntoView = vi.fn(() => {
      box.scrollLeft = 0;
    });
    expect(focusNode(verb)).toBe(true);
    expect(tile.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
    expect(box.scrollLeft).toBe(-40);
    expect(focusNode(null)).toBe(false);
    expect(focusNode('missing')).toBe(false);
    expect(document.activeElement).toBe(tile);
  });

  it('returns to a toolbar opener first, then Next once, then the cursor', () => {
    const tile = button(verb);
    const role = button();
    const next = button();
    next.dataset.nextSentence = '';
    ui().select(verb);
    menuOpenedFrom(role);
    wantNext();
    focusHome();
    expect(document.activeElement).toBe(role);
    focusHome();
    expect(document.activeElement).toBe(next);
    menuOpenedFrom(button(book));
    focusHome();
    expect(document.activeElement).toBe(tile);
    next.remove();
    role.focus();
    menuOpenedFrom(role);
    role.disabled = true;
    wantNext();
    focusHome();
    expect(document.activeElement).toBe(tile);
  });

  it('replacing a menu leaves focus with the new panel and forgets the old opener', () => {
    const tile = button(verb);
    const panel = button();
    moveCursor(verb);
    menuOpenedFrom(button());
    press('r');
    expect(menuOpen()).toBe(true);
    panel.focus();
    dismissMenus(false);
    vi.advanceTimersToNextFrame();
    expect(menuOpen()).toBe(false);
    expect(document.activeElement).toBe(panel);
    focusHome();
    expect(document.activeElement).toBe(tile);
  });

  it('Enter seeks the first unfinished part, then opens it; Esc backs out one step at a time', () => {
    press('Enter');
    expect(ui().selected).toBeNull();
    eraseAt(subject);
    press('Enter');
    expect(ui().selected).toBe(subject);
    expect(menuOpen()).toBe(false);
    press('Enter');
    expect(flow().popover).toMatchObject({ partId: subject, step: 'type', phase: 'enter' });
    press('Escape');
    expect(menuOpen()).toBe(false);
    expect(ui().selected).toBe(subject);
    press('Escape');
    press('Escape');
    expect(ui().selected).toBeNull();
  });

  it('distinguishes the first click on a completed part from a repeat click or Enter', () => {
    const tile = button(verb);
    tile.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    cursorFollowsFocus(verb);
    activate(verb);
    expect(ui().selected).toBe(verb);
    expect(menuOpen()).toBe(false);
    tile.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    cursorFollowsFocus(verb);
    activate(verb);
    expect(menuOpen()).toBe(true);
    dismissMenus();
    press('Enter');
    expect(flow().popover).toMatchObject({ partId: verb, phase: 'enter' });
  });

  it('reclaims a focused diagram node only on a non-Esc key', () => {
    const host = document.createElement('div');
    host.dataset.testid = 'diagram-host';
    document.body.append(host);
    const tile = button(book, host);
    moveCursor(book);
    press('Escape', {}, tile);
    expect(ui().selected).toBeNull();
    expect(press('Enter', {}, tile)).toBe(true);
    expect(flow().popover?.partId).toBe(book);
  });

  it('passes sentence navigation to the book and opens the shortcut sheet', () => {
    const bookKeys = { goPrev: vi.fn(), goNext: vi.fn() };
    runKey('prevSentence', bookKeys);
    runKey('nextSentence', bookKeys);
    expect(bookKeys.goPrev).toHaveBeenCalledOnce();
    expect(bookKeys.goNext).toHaveBeenCalledOnce();
    press('[');
    press(']');
    press('?');
    expect(ui().keySheet).toBe(true);
  });
});

describe('keyboard ownership', () => {
  it('respects fields, other buttons, menus, modals, consumed events and unknown keys', () => {
    const field = document.createElement('input');
    document.body.append(field);
    const other = button();
    expect(press('h', {}, field)).toBe(false);
    expect(press('Enter', {}, other)).toBe(false);
    expect(press(' ', {}, other)).toBe(false);
    expect(press('F1')).toBe(false);
    other.setAttribute('role', 'menu');
    expect(press('w', {}, other)).toBe(false);
    document.body.addEventListener('keydown', (e) => e.preventDefault(), { once: true });
    press('h');
    const dialog = document.createElement('dialog');
    dialog.open = true;
    document.body.append(dialog);
    expect(press('w')).toBe(false);
    expect(press('z', { ctrlKey: true }, window)).toBe(false);
    expect(ui().selected).toBeNull();
  });

  it('lets only modified undo/redo reach through a modal card sheet, never through its field', () => {
    ui().select(verb);
    press('x');
    expect(partOf(view(), verb)?.type).toBeUndefined();
    const sheet = document.createElement('div');
    sheet.dataset.sheet = '';
    sheet.setAttribute('aria-modal', 'true');
    document.body.append(sheet);
    const card = document.createElement('section');
    card.dataset.ownKeys = '';
    sheet.append(card);
    const field = document.createElement('input');
    card.append(field);
    expect(press('z', { ctrlKey: true }, field)).toBe(false);
    expect(press('u', {}, card)).toBe(false);
    expect(press('z', { metaKey: true }, card)).toBe(true);
    expect(partOf(view(), verb)?.type).toBe('fiil');
    expect(press('z', { ctrlKey: true, shiftKey: true }, card)).toBe(true);
    expect(partOf(view(), verb)?.type).toBeUndefined();
  });

  it('swallows held verbs without repeating edits and ignores list commands', () => {
    ui().select(verb);
    expect(press('x', { repeat: true })).toBe(true);
    runKey('listOpen', ctx);
    expect(useDoc.getState().past).toHaveLength(0);
    expect(menuOpen()).toBe(false);
  });
});

describe('jump hints', () => {
  it('offers only mounted, visible targets with room for a hint; a jump extends a visual range', () => {
    press('f');
    expect(ui().mode).toBe('normal');
    const box = document.createElement('div');
    box.dataset.diagramScroller = '';
    box.getBoundingClientRect = () => new DOMRect(50, 0, 100, 100);
    document.body.append(box);
    button(verb, box).getBoundingClientRect = () => new DOMRect(40, 0);
    button(subject, box).getBoundingClientRect = () => new DOMRect(140, 0);
    const tile = button(book, box);
    tile.getBoundingClientRect = () => new DOMRect(50, 0);
    button(grammar, box).getBoundingClientRect = () => new DOMRect(60, -1);
    moveCursor(verb);
    press('v');
    press('f');
    expect(ui().hints).toEqual(new Map([[book, 'a']]));
    expect(press('ArrowLeft')).toBe(false);
    press('ش', { code: 'KeyA' });
    expect(document.activeElement).toBe(tile);
    expect(ui().mode).toBe('visual');
    expect(ui().picked).toEqual([verb, subject, book]);
  });

  it('waits for a second letter on a long sentence; a miss or cancellation leaves the cursor', () => {
    loadDoc(null, newDoc('بيت '.repeat(30)));
    const keys = layout();
    for (const key of keys) button(key);
    press('f');
    press('a');
    expect(ui().hintTyped).toBe('a');
    press('s');
    expect(ui().selected).toBe(keys[1]);
    press('f');
    press('z');
    expect(ui().mode).toBe('normal');
    press('f');
    press('Escape');
    expect(ui().hints).toBeNull();
    press('f');
    runKey('escape', ctx);
    expect(ui().mode).toBe('normal');
    press('f');
    cancelMode();
    expect(ui()).toMatchObject({ mode: 'normal', hints: null, hintTyped: '', selected: keys[1] });
  });
});

describe('picking and grouping', () => {
  it('extends from the original anchor with Shift arrows, toggles gaps and groups on Enter', () => {
    moveCursor(subject);
    press('ArrowRight', { shiftKey: true });
    expect(ui().picked).toEqual([verb, subject]);
    press('ArrowLeft', { shiftKey: true });
    expect(ui().picked).toEqual([subject]);
    press('ArrowLeft', { shiftKey: true });
    press(' ');
    press('h');
    expect(ui().picked).toEqual([subject, grammar]);
    press('Enter');
    const group = view().parentOf.get(subject)?.parent;
    expect(group?.children.map((c) => c.childId)).toEqual([subject, grammar]);
    expect(ui()).toMatchObject({
      mode: 'normal',
      picked: [],
      selected: group?.id,
      popover: { kind: 'groupLabel', id: group?.id, step: 'construction' },
    });
  });

  it('Space starts independent picks; g groups only those nodes', () => {
    moveCursor(verb);
    press(' ');
    press('w');
    press(' ');
    press('w');
    expect(ui().picked).toEqual([verb, subject]);
    press('g');
    expect(view().parentOf.get(verb)?.parent.id).toBe(ui().selected);
    expect(view().parentOf.get(book)?.parent.id).toBe(object);
  });

  it('modifier clicks seed from the cursor, keep an existing range and stop extending it', () => {
    activate(verb, { add: true });
    expect(ui().picked).toEqual([verb]);
    press('Escape');
    activate(book, { add: true });
    expect(ui().picked).toEqual([verb, book]);
    press('v');
    expect(ui().mode).toBe('normal');
    press('v');
    press('h');
    holdToPick(book);
    holdToPick(verb);
    press('l');
    expect(ui().picked).toEqual([verb, book, grammar]);
    activate(grammar, { add: true });
    expect(ui().picked).toEqual([verb, book]);
    activate(object);
    expect(ui()).toMatchObject({
      mode: 'normal',
      picked: [],
      popover: { id: object, step: 'construction' },
    });
  });

  it('a hold starts the Group tool; repeated holds keep a pick, taps toggle, Group commits', () => {
    holdToPick('hole:slot');
    holdToPick('missing');
    expect(ui().tool).toBe('select');
    const tile = button(verb);
    holdToPick(verb);
    expect(document.activeElement).toBe(tile);
    holdToPick(verb);
    holdToPick(subject);
    activate(subject);
    expect(ui()).toMatchObject({ tool: 'group', picked: [verb] });
    activate(subject);
    toolbarTool('group');
    expect(ui()).toMatchObject({ tool: 'select', picked: [], popover: { kind: 'groupLabel' } });
    expect(
      view()
        .parentOf.get(verb)
        ?.parent.children.map((c) => c.childId),
    ).toEqual([verb, subject]);
  });

  it('the mode chip cancels picking without losing the cursor, even with a waiting tool', () => {
    moveCursor(book);
    toolbarTool('group');
    activate(verb);
    cancelMode();
    expect(ui()).toMatchObject({ selected: verb, picked: [], tool: 'select' });
    toolbarTool('group');
    cancelMode();
    expect(ui().tool).toBe('select');
  });

  it('on a phone Group returns to the word row without picking a word', () => {
    moveCursor(object);
    toolbarTool('group', true);
    expect(ui()).toMatchObject({ selected: book, tool: 'group', picked: [] });
  });

  it('does not group holes, arcs or an empty visual selection', () => {
    moveCursor(verb);
    activate('hole:slot', { add: true });
    makeGroup(['rel:arc', 'hole:slot']);
    makeGroup(['deleted']);
    press('v');
    press(' ');
    press('g');
    expect(ui()).toMatchObject({ selected: verb, mode: 'visual', picked: [], popover: null });
    expect(useDoc.getState().past).toHaveLength(0);
  });
});

describe('one-shot tools and their shortcuts', () => {
  it('Split and Implicit act on a selected part and replace any earlier menu', () => {
    moveCursor(subject);
    toolbarTool('split');
    expect(flow().split).toMatchObject({ wordIndex: 1, phase: 'enter' });
    toolbarTool('implicit');
    expect(flow().split).toBeNull();
    expect(ui().popover).toEqual({ kind: 'implicit', id: subject });
    press('Escape');
    press('s');
    expect(flow().split?.wordIndex).toBe(1);
    press('Escape');
    expect(menuOpen()).toBe(false);
    press('o');
    expect(ui().popover).toEqual({ kind: 'implicit', id: subject });
  });

  it('Split and Implicit wait past an unsuitable group and spring back after a part', () => {
    ui().select(object);
    toolbarTool('split');
    activate(object);
    expect(ui().tool).toBe('split');
    activate(verb);
    expect(flow().split?.wordIndex).toBe(0);
    expect(ui().tool).toBe('select');
    dismissMenus();
    ui().select(object);
    toolbarTool('implicit');
    activate(object);
    activate('missing');
    expect(ui().tool).toBe('implicit');
    activate(book);
    expect(ui()).toMatchObject({ tool: 'select', popover: { kind: 'implicit', id: book } });
  });

  it('a waiting tool can be cancelled by Esc or Select', () => {
    toolbarTool('split');
    press('Escape');
    expect(ui().tool).toBe('select');
    toolbarTool('implicit');
    toolbarTool('select');
    expect(ui().tool).toBe('select');
    expect(menuOpen()).toBe(false);
  });

  it('relates to a different node only; dismissing the sheet clears source and tool', () => {
    toolbarTool('relate');
    activate(verb);
    activate(verb);
    expect(ui()).toMatchObject({ pending: verb, popover: null });
    activate(subject);
    expect(ui().popover).toEqual({ kind: 'relation', from: verb, to: subject, query: '' });
    dismissMenus();
    expect(ui()).toMatchObject({ pending: null, tool: 'select', popover: null, selected: subject });
    toolbarTool('relate');
    expect(ui().pending).toBe(subject);
    cancelMode();
    expect(ui().pending).toBeNull();
  });

  it('a marks a source, Enter or a chooses the target, Esc cancels', () => {
    moveCursor(verb);
    press('a');
    press('h');
    press('a');
    expect(ui().popover).toEqual({ kind: 'relation', from: verb, to: subject, query: '' });
    press('Escape');
    expect(ui().pending).toBeNull();
    press('a');
    moveCursor(object);
    press('Enter');
    expect(ui().popover).toEqual({ kind: 'relation', from: subject, to: object, query: '' });
    press('Escape');
    press('a');
    ui().select(null);
    press('a');
    expect(ui()).toMatchObject({ pending: object, popover: null });
    press('Escape');
    expect(ui().pending).toBeNull();
  });

  it('Erase acts immediately on a cursor or waits for one click', () => {
    toolbarTool('erase');
    activate(verb);
    expect(ui().tool).toBe('select');
    expect(partOf(view(), verb)?.role).toBeNull();
    moveCursor(book);
    toolbarTool('erase');
    expect(partOf(view(), book)?.role).toBeNull();
    expect(ui().selected).toBe(book);
    press('u');
    expect(partOf(view(), book)?.role).toBe('role/mudaf');
  });
});

function addHole() {
  apply({ op: 'slot.add', parentId: object, edgeId: 'slot', role: 'role/mudaf_ilayh' });
  layout();
}
const hole = 'hole:slot';

describe('holes, arcs and removal', () => {
  it('inspects through the parent and toggles filling by tap, Esc and the mode chip', () => {
    addHole();
    moveCursor(hole);
    press('i');
    expect(ui().inspectorOpen).toBe(true);
    activate(hole);
    expect(ui().filling).toBe('slot');
    activate(hole);
    expect(ui().filling).toBeNull();
    press('Enter');
    cancelMode();
    expect(ui().filling).toBeNull();
    press('Enter');
    press('Escape');
    expect(ui()).toMatchObject({ selected: hole, filling: null });
    activate(hole);
    activate(subject);
    expect(ui()).toMatchObject({ selected: subject, filling: null });
    expect(view().parentOf.get(subject)).toMatchObject({
      parent: { id: object },
      child: { role: 'role/mudaf_ilayh' },
    });
  });

  it('erases a slot back to its parent, or clears the cursor without a layout', () => {
    addHole();
    toolbarTool('erase');
    activate(hole);
    expect(ui()).toMatchObject({ selected: object, tool: 'select' });
    expect(layout()).not.toContain(hole);
    press('u');
    moveCursor(hole);
    setNavGraph(null);
    press('i');
    expect(ui().inspectorOpen).toBe(false);
    toolbarTool('erase');
    expect(ui().selected).toBeNull();
    expect(layout()).not.toContain(hole);
  });

  it('selects a relation without labelling it; removing it clears selection', () => {
    loadDoc(null, examples.ex02 as AnalysisDoc);
    layout();
    const arc = 'rel:ex02:r16';
    activate(arc);
    expect(ui()).toMatchObject({ selected: arc, popover: null });
    ui().select(null);
    toolbarTool('erase');
    activate(arc);
    expect(view().doc.relations['ex02:r16']).toBeUndefined();
    expect(ui()).toMatchObject({ tool: 'select', selected: null });
  });

  it('ungrouping selects the head, then falls back to the first child or no cursor', () => {
    // Put the head second so head and reading order give different answers.
    apply({ op: 'role.set', edgeId: 'ex01:e6', role: 'role/mudaf_ilayh' });
    apply({ op: 'role.set', edgeId: 'ex01:e7', role: 'role/mudaf' });
    layout();
    eraseAt(object);
    expect(view().doc.nodes[object]).toBeUndefined();
    expect(ui().selected).toBe(grammar);
    press('u');
    apply({ op: 'construction.set', nodeId: object, construction: null });
    layout();
    eraseAt(object);
    expect(ui().selected).toBe(book);
    press('u');
    moveCursor(object);
    press('-');
    expect(ui().collapsed.has(object)).toBe(true);
    layout();
    press('x');
    expect(ui().selected).toBeNull();
  });

  it('moves to the preceding tile after deleting an implied word, even across a pending layout', () => {
    apply(addImplicitOps(view(), subject, { implicitKind: 'mustatir' }, newId));
    const implied = layout()[2] as string;
    expect(view().doc.nodes[implied]?.kind).toBe('implicit');
    eraseAt(implied);
    expect(ui().selected).toBe(subject);
    expect(view().doc.nodes[implied]).toBeUndefined();
    layout();
    press('u');
    eraseAt(implied);
    expect(ui().selected).toBe(verb);
    press('u');
    setNavGraph(null);
    eraseAt(implied);
    expect(ui().selected).toBeNull();
  });
});

describe('labelling from the cursor', () => {
  it('r opens a role on a part or child group; c edits construction only on a group', () => {
    moveCursor(subject);
    press('c');
    expect(menuOpen()).toBe(false);
    press('r');
    expect(flow().popover).toMatchObject({ partId: subject, step: 'role', phase: 'enter' });
    activate(object);
    expect(flow().popover?.phase).toBe('exit');
    expect(ui().popover).toMatchObject({ kind: 'groupLabel', step: 'construction' });
    press('r');
    expect(ui().popover).toMatchObject({ id: object, step: 'role' });
    press('c');
    expect(ui().popover).toMatchObject({ id: object, step: 'construction' });
    moveCursor(view().doc.roots[0] as string);
    press('r');
    expect(ui().popover).toMatchObject({ id: view().doc.roots[0], step: 'construction' });
  });

  it('offers notes for typed parts and the inspector for groups', () => {
    moveCursor(object);
    press('1');
    press('m');
    expect(ui().notesOpen).toBe(false);
    expect(useDoc.getState().past).toHaveLength(0);
    press('i');
    expect(ui().inspectorOpen).toBe(true);
    moveCursor(subject);
    press('x');
    press('m');
    expect(ui().notesOpen).toBe(false);
    press('1');
    press('Escape');
    press('m');
    expect(ui().notesOpen).toBe(true);
  });

  it('a type digit offers optional labels; after Skip, Enter passes over a type-only word', () => {
    eraseAt(verb);
    apply({ op: 'role.set', edgeId: 'ex01:e10', role: null });
    eraseAt(book);
    moveCursor(verb);
    press('2');
    expect(partOf(view(), verb)?.type).toBe('fiil');
    expect(flow()).toMatchObject({
      advancing: null,
      popover: { step: 'label', partId: verb, phase: 'enter' },
    });
    dispatch({ type: 'SKIP' });
    expect(flow().advancing).toBe(verb);
    expect(press('Enter')).toBe(true);
    expect(flow()).toMatchObject({
      advancing: null,
      popover: { step: 'type', partId: book, phase: 'enter' },
    });
    expect(ui().selected).toBe(book);
    expect(partOf(view(), subject)).toMatchObject({ type: 'ism', role: null });
    press('1');
    dispatch({ type: 'SKIP' });
    vi.runAllTimers();
    expect(flow().announcement.text).toBe(ALL_LABELLED);
    expect(menuOpen()).toBe(false);
    expect(partOf(view(), book)?.type).toBe('ism');
  });

  it.each(['2', 'w'])(
    'a fast %s reveals the next picker without picking or moving past it',
    (key) => {
      eraseAt(verb);
      eraseAt(subject);
      moveCursor(verb);
      press('2');
      dispatch({ type: 'SKIP' });
      expect(press(key)).toBe(true);
      vi.runAllTimers();
      expect(ui().selected).toBe(subject);
      expect(flow().popover).toMatchObject({ partId: subject, step: 'type', phase: 'enter' });
      expect(partOf(view(), subject)?.type).toBeUndefined();
      expect(partOf(view(), verb)?.type).toBe('fiil');
    },
  );

  it('w still moves the cursor after Skip when there is no next picker', () => {
    eraseAt(verb);
    moveCursor(verb);
    press('2');
    dispatch({ type: 'SKIP' });
    expect(flow().advancing).toBe(verb);
    expect(press('w')).toBe(true);
    vi.runAllTimers();
    expect(ui().selected).toBe(subject);
    expect(flow().advancing).toBeNull();
    expect(menuOpen()).toBe(false);
  });

  it('Ctrl+Z during the advance restores the label picker and undoes only the role', () => {
    eraseAt(verb);
    eraseAt(subject);
    activate(verb);
    press('2');
    dispatch({ type: 'PICK_ROLE', roleId: 'role/fiil' });
    expect(flow().popover?.step).toBe('class');
    expect(partOf(view(), verb)?.role).toBe('role/fiil');
    dispatch({ type: 'SKIP' });
    expect(flow().advancing).toBe(verb);
    expect(press('z', { ctrlKey: true })).toBe(true);
    vi.runAllTimers();
    expect(flow().popover).toMatchObject({ partId: verb, step: 'label', phase: 'enter' });
    expect(partOf(view(), verb)).toMatchObject({ type: 'fiil', role: null });
    expect(ui().selected).toBe(verb);
  });

  it.each(['Escape', 'ArrowLeft', 'dismiss'])(
    '%s stops an advance without starting a menu',
    (action) => {
      eraseAt(verb);
      eraseAt(subject);
      moveCursor(verb);
      press('3');
      expect(partOf(view(), verb)?.type).toBe('harf');
      dispatch({ type: 'SKIP' });
      expect(flow().advancing).toBe(verb);
      if (action === 'dismiss') dismissMenus();
      else press(action);
      vi.runAllTimers();
      expect(flow().advancing).toBeNull();
      expect(menuOpen()).toBe(false);
      expect(ui().selected).toBe(action === 'ArrowLeft' ? subject : verb);
    },
  );
});

describe('dot repeat', () => {
  it('requires a completed edit and a cursor; an identical edit adds no undo step', () => {
    press('.');
    expect(flow().announcement.text).toBe('Nothing to repeat yet.');
    partLabelled(subject);
    press('.');
    expect(flow().announcement.text).toBe('Nothing to repeat it on.');
    moveCursor(subject);
    setNavGraph(null);
    press('.');
    expect(flow().announcement.text).toBe('Already labelled so.');
    expect(useDoc.getState().past).toHaveLength(0);
  });

  it('repeats a complete type and role in two undo steps, then moves to another unfinished part', () => {
    partLabelled(subject);
    eraseAt(verb);
    partLabelled(verb);
    eraseAt(grammar);
    moveCursor(verb);
    press('.');
    expect(partOf(view(), verb)).toMatchObject({ type: 'ism', role: 'role/fail' });
    expect(ui().selected).toBe(grammar);
    expect(flow().announcement.text).toBe('قَرَأَ: repeated.');
    press('u');
    expect(partOf(view(), verb)).toMatchObject({ type: 'ism', role: null });
    press('u');
    expect(partOf(view(), verb)?.type).toBeUndefined();
  });

  it('repeats a group construction and role without jumping back to unfinished parts', () => {
    groupLabelled(object);
    eraseAt(book);
    makeGroup([verb, subject]);
    const id = ui().selected as string;
    layout();
    dismissMenus();
    press('.');
    expect(view().doc.nodes[id]).toMatchObject({ construction: 'cx/murakkab_idafi' });
    expect(view().parentOf.get(id)?.child.role).toBe('role/maful_bih');
    expect(ui().selected).toBe(id);
  });

  it('stops between the two edits if the sentence unloads after the first', () => {
    partLabelled(subject);
    moveCursor(verb);
    const stop = useDoc.subscribe((s) => {
      if (s.doc) useDoc.setState({ doc: null });
    });
    try {
      press('.');
      expect(useDoc.getState().past).toHaveLength(1);
      expect(currentView()).toBeNull();
      expect(flow().announcement.text).toBe('');
    } finally {
      stop();
    }
  });
});

describe('group advance', () => {
  const wait = DUR.fast + ADVANCE_PAUSE;
  const clearConstruction = (nodeId: string) =>
    apply({ op: 'construction.set', nodeId, construction: null });

  it('holds the sheet for the next group, then asks for its missing construction', () => {
    clearConstruction(object);
    groupLabelled(sentence);
    expect(flow().groupNext).toBe(object);
    vi.advanceTimersByTime(wait - 1);
    expect(menuOpen()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(groupAdvancing()).toBe(false);
    expect(flow().groupNext).toBeNull();
    expect(ui()).toMatchObject({
      selected: object,
      popover: { kind: 'groupLabel', step: 'construction' },
    });
  });

  it('asks only for a missing group role and skips the pause with reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    apply({ op: 'role.set', edgeId: 'ex01:e11', role: null });
    groupLabelled(sentence);
    vi.advanceTimersByTime(0);
    expect(ui().popover).toMatchObject({ id: object, step: 'role' });
  });

  it('does not hold the sheet for a hole, but focuses it and starts filling', () => {
    addHole();
    const tile = button(hole);
    groupLabelled(object);
    expect(flow().groupNext).toBeNull();
    vi.advanceTimersByTime(wait);
    expect(document.activeElement).toBe(tile);
    expect(ui()).toMatchObject({ selected: hole, filling: 'slot', popover: null });
  });

  it('waits on an unfinished sentence without opening it, unless another menu took over', () => {
    clearConstruction(sentence);
    groupLabelled(object);
    vi.advanceTimersByTime(wait);
    expect(ui()).toMatchObject({ selected: sentence, popover: null });
    expect(flow().announcement.text).toBe('');
    groupLabelled(object);
    activate(object);
    vi.advanceTimersByTime(wait);
    expect(ui().selected).toBe(object);
    expect(ui().popover?.kind).toBe('groupLabel');
  });

  it('on a phone Group returns from the sentence to the word beside the last bracket', () => {
    clearConstruction(sentence);
    groupLabelled(object);
    vi.advanceTimersByTime(wait);
    expect(ui().selected).toBe(sentence);
    const tile = button(subject);
    toolbarTool('group', true);
    expect(document.activeElement).toBe(tile);
    expect(ui()).toMatchObject({ selected: subject, tool: 'group', picked: [] });
  });

  // IDs are local to the analysis. An imported group can have a reserved prefix, or a key
  // that belongs to a different kind of node in the next document before its first layout.
  function importedGroup(key: string) {
    loadDoc(null, newDoc('في البيت اليوم'));
    const childIds = layout().slice(0, 2);
    apply({
      op: 'group',
      nodeId: key,
      childIds,
      edgeIds: childIds.map(newId),
      construction: 'cx/jar_majrur',
    });
    layout();
    const parent = view().parentOf.get(key)?.parent.id as string;
    groupLabelled(parent);
    expect(flow().groupNext).toBe(key);
  }

  it('does not open a group picker for a reserved relation key', () => {
    importedGroup('rel:label');
    vi.advanceTimersByTime(wait);
    expect(menuOpen()).toBe(false);
    expect(ui().selected).toBeNull();
  });

  it('uses the live node kind if the old bracket key now names a part', () => {
    importedGroup(verb);
    loadDoc(null, examples.ex01 as AnalysisDoc);
    eraseAt(verb);
    vi.advanceTimersByTime(wait);
    expect(ui().popover).toBeNull();
    expect(flow().popover).toMatchObject({ partId: verb, step: 'type', phase: 'enter' });
  });

  it('Esc withdraws the queued group and retains the cursor', () => {
    clearConstruction(object);
    moveCursor(sentence);
    groupLabelled(sentence);
    expect(groupAdvancing()).toBe(true);
    press('Escape');
    vi.runAllTimers();
    expect(flow().groupNext).toBeNull();
    expect(menuOpen()).toBe(false);
    expect(ui().selected).toBe(sentence);
  });

  it('rechecks at wake-up and does nothing once the work is done or the graph has gone', () => {
    clearConstruction(object);
    groupLabelled(sentence);
    useDoc.getState().undo();
    vi.advanceTimersByTime(wait);
    expect(menuOpen()).toBe(false);
    groupLabelled(view().doc.roots[0] as string);
    expect(ui().lastEdit).toMatchObject({ kind: 'group', role: null });
    setNavGraph(null);
    vi.advanceTimersByTime(wait);
    expect(ui().selected).toBeNull();
  });
});

describe('Word forms', () => {
  function start() {
    const card = button();
    card.dataset.sarfPass = '';
    moveCursor(verb);
    press('t');
    expect(passOn()).toBe(true);
    return card;
  }

  it('cannot interrupt a label menu; once running, it takes focus, word clicks and holds', () => {
    moveCursor(verb);
    press('Enter');
    press('t');
    expect(passOn()).toBe(false);
    dismissMenus();
    const card = start();
    focusHome();
    expect(document.activeElement).toBe(card);
    holdToPick(subject);
    activate(subject);
    activate(object);
    expect(ui()).toMatchObject({ selected: subject, tool: 'select', picked: [] });
    expect(menuOpen()).toBe(false);
    expect(usePass.getState().partId).toBe(subject);
    expect(document.activeElement).toBe(card);
    toolbarTool('select');
    expect(passOn()).toBe(false);
  });

  it('Esc first stops a pass advance and returns focus, then ends the pass', () => {
    const card = start();
    dispatchPass({ type: 'SKIP_WORD' });
    press('Escape');
    expect(usePass.getState()).toMatchObject({ phase: 'asking', partId: verb });
    expect(document.activeElement).toBe(card);
    press('Escape');
    expect(passOn()).toBe(false);
  });

  it.each(['1', 'ArrowLeft', 'ArrowRight', 'j', 'k', 'Enter', 'Delete', ' ', 'PageUp'])(
    '%s outside the card finishes its advance and restores focus instead of editing',
    (key) => {
      const card = start();
      dispatchPass({ type: 'NEXT_WORD' });
      expect(press(key)).toBe(true);
      expect(usePass.getState()).toMatchObject({ phase: 'asking', partId: subject });
      expect(document.activeElement).toBe(card);
      expect(useDoc.getState().past).toHaveLength(0);
    },
  );
});

describe('commands without a target', () => {
  it.each(['s', 'o', 'a', 'x', '-', 'm', 'v', ' ', 'r', 'c', '1'])('%s needs a cursor', (key) => {
    expect(press(key)).toBe(true);
    expect(ui()).toMatchObject({ selected: null, notesOpen: false, mode: 'normal', pending: null });
    expect(ui().collapsed.size).toBe(0);
    expect(menuOpen()).toBe(false);
    expect(useDoc.getState().past).toHaveLength(0);
  });

  it('does not navigate or offer jumps before the diagram has published a graph', () => {
    setNavGraph(null);
    expect(navGraph()).toBeNull();
    expect(press('Enter', {}, window)).toBe(true);
    press('w');
    press('f');
    expect(ui()).toMatchObject({ selected: null, mode: 'normal' });
  });

  it('ignores stale clicks, edits and advances while the document is unloaded', () => {
    ui().select(verb);
    useDoc.setState({ doc: null });
    activate(subject);
    eraseAt(object);
    partLabelled(verb);
    groupLabelled(object);
    vi.runAllTimers();
    press('s');
    expect(menuOpen()).toBe(false);
    expect(ui()).toMatchObject({ lastEdit: null, selected: verb });
    expect(useDoc.getState().past).toHaveLength(0);
  });
});
