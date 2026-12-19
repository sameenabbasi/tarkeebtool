import {
  eraseOp,
  fillSlotOp,
  groupOp,
  type Id,
  newId,
  nextUnlabelled,
  partOf,
  surfaceText,
  type View,
  type WordType,
} from '@tarkeeb/core';
import { flushSync } from 'react-dom';
import { ADVANCE_PAUSE, DUR, prefersReducedMotion } from '../ui/motion.ts';
import { isField, modalUp } from '../ui/roving.ts';
import { canInspect } from './Inspector.tsx';
import { hintChar, type KeyId, type KeyLike, matchKey } from './keymap.ts';
import { announce, dispatch, flushAdvance, undoLastLabel, useFlow } from './label/runtime.ts';
import { bankOf } from './NotesCard.tsx';
import {
  groupPickStart,
  hintStep,
  hintsFor,
  type Motion,
  move,
  type NavGraph,
  nextTodo,
  sentenceTodo,
} from './nav.ts';
import {
  dispatchPass,
  endPass,
  flushPass,
  focusPass,
  passOn,
  passUndo,
  setPassHooks,
  togglePass,
  usePass,
} from './sarf/passRuntime.ts';
import { currentView, redo, undo, useDoc, useUi } from './store.ts';
import type { Tool } from './Toolbar.tsx';
import {
  displayMode,
  escAction,
  NO_VISUAL,
  repeatOps,
  toggleNode,
  type Visual,
  visualPicks,
} from './vim.ts';

/**
 * The cursor flow at run time (labelling flow v2 · A · Vim): the global key handler, what a click
 * or Enter does on a node, the one-shot tools and the groups' auto-advance. The pure rules live in
 * nav.ts, vim.ts and keymap.ts; this file only reads the stores, applies ops and moves focus.
 */

// ---------------------------------------------------------------- the cursor's graph and focus

let graph: NavGraph | null = null;
/** The diagram publishes its node graph after every layout. */
export const setNavGraph = (g: NavGraph | null) => {
  graph = g;
  if (!g) groupReturn = null;
};
export const navGraph = () => graph;

const nodeEl = (key: string) =>
  document.querySelector<HTMLElement>(`[data-nav="${CSS.escape(key)}"]`);

/** The cursor is DOM focus: put focus on the node. The page brings it into view vertically; the
 * diagram scrolls itself sideways (it follows the cursor, render/useDiagramScroll.ts). */
export function focusNode(key: string | null | undefined): boolean {
  const el = key ? nodeEl(key) : null;
  if (!el) return false;
  el.focus({ preventScroll: true });
  const scroller = el.closest('[data-diagram-scroller]');
  const left = scroller?.scrollLeft ?? 0;
  el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  if (scroller) scroller.scrollLeft = left;
  return true;
}

/** Where focus belongs when nothing else has it: the control a menu was opened from (the
 * toolbar's Role ▾), Next once the sentence is complete (just after it became so), else the
 * cursor. */
let nextWanted = false;
export function wantNext() {
  nextWanted = true;
}
let opener: HTMLElement | null = null;
/** A menu is opening from a control outside the diagram: focus goes back there when it closes. */
export function menuOpenedFrom(el: Element | null) {
  opener = el instanceof HTMLElement && !el.closest('[data-nav]') ? el : null;
}
export function focusHome() {
  // The ṣarf pass holds focus in its card while it runs (docs/HANDOFF-sarf.md §2d).
  if (passOn() && focusPass()) return;
  const o = opener;
  opener = null;
  if (o?.isConnected && !o.closest('[inert]') && !(o as HTMLButtonElement).disabled) {
    o.focus();
    return;
  }
  if (nextWanted) {
    const next = document.querySelector<HTMLElement>('[data-next-sentence]');
    nextWanted = false;
    if (next) {
      next.focus();
      return;
    }
  }
  focusNode(useUi.getState().selected);
}

/** Moves the cursor (selection and focus together). In visual mode the selection follows. */
export function moveCursor(to: string | null, motion?: Motion) {
  if (!to) return;
  const ui = useUi.getState();
  const from = ui.selected;
  if (motion === 'down' && from) ui.setVim({ cameFrom: { ...ui.cameFrom, [to]: from } });
  ui.select(to);
  if (ui.mode === 'visual' && graph) {
    useUi.setState({ picked: visualPicks(graph, ui.visual, to) });
  }
  focusNode(to);
}

/** A tile or label took focus (Tab, a click): the cursor follows it. Only motions extend a
 * visual range; a click's own effect (Shift/Ctrl adds the node) comes after its focus. */
/** What the cursor was when the last press began (a capture listener, before focus moves). */
let selectedAtPress: string | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    () => {
      selectedAtPress = useUi.getState().selected;
    },
    true,
  );
}

export function cursorFollowsFocus(key: string) {
  const ui = useUi.getState();
  if (ui.selected !== key) ui.select(key);
}

// ---------------------------------------------------------------- helpers

const isHole = (k: string) => k.startsWith('hole:');
const isArc = (k: string) => k.startsWith('rel:');
const isNodeKey = (k: string | null): k is Id => !!k && !isHole(k) && !isArc(k);
const isGroupNode = (v: View, id: Id) => v.doc.nodes[id]?.kind === 'composition';

/** Any menu or popover open (not one playing its exit). */
export function menuOpen(): boolean {
  const f = useFlow.getState();
  return !!useUi.getState().popover || !!f.split || (!!f.popover && f.popover.phase === 'enter');
}

function closeMenus() {
  const ui = useUi.getState();
  const f = useFlow.getState();
  if (f.split) dispatch({ type: 'SPLIT_CLOSE' });
  if (ui.popover) {
    if (ui.popover.kind === 'relation') ui.setPending(null);
    ui.closePopover();
  }
  if (f.popover?.phase === 'enter') dispatch({ type: 'CLOSE' });
}

/**
 * Put away the diagram's menu and any delayed advance. A replacement panel takes focus itself.
 */
export function dismissMenus(restoreFocus = true) {
  // The ṣarf pass's sheet is the same sheet: it goes too (docs/HANDOFF-sarf.md §2a).
  endPass();
  cancelGroupAdvance();
  if (useFlow.getState().advancing) dispatch({ type: 'CANCEL_ADVANCE' });
  const relating = useUi.getState().popover?.kind === 'relation';
  closeMenus();
  if (relating) useUi.getState().endTool();
  if (restoreFocus) focusHome();
  else opener = null;
}

/**
 * Press and hold on a word, then let go (mobile §4e, §4f): picking starts with it, or it joins
 * the picks when picking is on already. Taps then add or remove words (the Group tool waiting).
 */
export function holdToPick(key: string) {
  const ui = useUi.getState();
  if (!isNodeKey(key) || !currentView()?.doc.nodes[key]) return;
  // Picking words for a group is not part of the ṣarf pass.
  if (passOn()) return;
  cancelGroupAdvance();
  if (ui.mode === 'visual') {
    if (!ui.picked.includes(key)) addToSelection(key);
    return;
  }
  if (ui.tool !== 'group') {
    ui.setTool('group');
    dispatch({ type: 'TOOL', tool: 'group' });
  }
  const s = useUi.getState();
  if (!s.picked.includes(key)) s.togglePick(key);
  s.select(key);
  focusNode(key);
}

/** A one-shot tool has done its job: back to Select. */
function springBack() {
  const ui = useUi.getState();
  if (ui.tool !== 'select') {
    ui.endTool();
    dispatch({ type: 'TOOL', tool: 'select' });
  }
}

function leaveVisual() {
  useUi.setState({ mode: 'normal', visual: NO_VISUAL, picked: [] });
}

/**
 * Cancel on the phone's mode chip: leaves hints, fill, relate or picking as Esc would, and a
 * waiting tool with them; the cursor stays where it is.
 */
export function cancelMode() {
  const ui = useUi.getState();
  const mode = displayMode(ui);
  if (mode === 'hints') ui.setVim({ mode: ui.hintReturn, hints: null, hintTyped: '' });
  else if (mode === 'fill') ui.setFilling(null);
  else if (mode === 'relate') ui.setPending(null);
  else if (mode === 'visual') leaveVisual();
  springBack();
}

// ---------------------------------------------------------------- the groups' auto-advance

let groupTimer: number | undefined;
let groupReturn: { sentence: Id; group: Id } | null = null;
export const groupAdvancing = () => groupTimer !== undefined;
export function cancelGroupAdvance() {
  window.clearTimeout(groupTimer);
  groupTimer = undefined;
  if (useFlow.getState().groupNext) useFlow.setState({ groupNext: null });
}

/** Opens what a node needs: a part's label popover, a group's construction or role, a hole's fill. */
export function openFor(key: string) {
  const ui = useUi.getState();
  const view = currentView();
  if (!view) return;
  if (isHole(key)) {
    ui.select(key);
    ui.setFilling(key.slice(5));
    focusNode(key);
    return;
  }
  if (!isNodeKey(key)) return;
  const node = view.doc.nodes[key];
  if (node?.kind === 'composition') {
    ui.select(key);
    const edge = view.parentOf.get(key);
    const step = node.construction && edge && !edge.child.role ? 'role' : 'construction';
    ui.openPopover({ kind: 'groupLabel', id: key, step, query: '' });
  } else {
    dispatch({ type: 'CLICK_PART', id: key });
  }
}

/**
 * After a group's role (or a root's construction): the same rhythm as the parts' advance (exit
 * 100 + pause 80, then the next menu pops in), to the next *other* group or hole that still needs
 * work, never the sentence's own group: grouping may still be under way, and the app can't know
 * it is finished without analysing. With nothing else left, the cursor waits on the sentence's
 * label and the hint line says Enter labels it. Grouping itself never starts by itself.
 */
export function groupLabelled(id: Id) {
  const view = currentView();
  const node = view?.doc.nodes[id];
  if (node?.kind === 'composition') {
    const role = view?.parentOf.get(id)?.child.role ?? null;
    useUi.getState().setVim({
      lastEdit: { kind: 'group', construction: node.construction, role },
    });
  }
  cancelGroupAdvance();
  // What opens next is known now (a role changes no node's place): a phone's sheet stays up for a
  // group's menu, and goes down at once for a hole (fill opens no menu) or the sentence.
  const now = currentView();
  const coming = graph && now ? nextTodo(graph, now, id, 1, 'inner') : null;
  if (coming && !isHole(coming)) useFlow.setState({ groupNext: coming });
  const ms = prefersReducedMotion() ? 0 : DUR.fast + ADVANCE_PAUSE;
  groupTimer = window.setTimeout(() => {
    groupTimer = undefined;
    useFlow.setState({ groupNext: null });
    const v = currentView();
    if (!graph || !v) return;
    const next = nextTodo(graph, v, id, 1, 'inner');
    if (next) {
      openFor(next);
      return;
    }
    const sentence = sentenceTodo(graph, v, id);
    if (sentence && !menuOpen()) {
      groupReturn = { sentence, group: id };
      moveCursor(sentence);
    }
  }, ms);
}

/** A part was given a role through the label popover: `.` can repeat it. */
export function partLabelled(id: Id) {
  const v = currentView();
  const p = v ? partOf(v, id) : undefined;
  if (p?.type && p.role) {
    useUi.getState().setVim({ lastEdit: { kind: 'part', type: p.type, role: p.role } });
  }
}

// ---------------------------------------------------------------- verbs

/** Group the selection, then ask what it is (construction → role). */
export function makeGroup(keys?: readonly string[]) {
  const ui = useUi.getState();
  const view = currentView();
  const ids = (keys ?? ui.picked).filter(isNodeKey);
  if (!view || ids.length === 0) return;
  const op = groupOp(view, ids, null, newId);
  if (op?.op === 'group' && useDoc.getState().apply(op)) {
    leaveVisual();
    springBack();
    ui.select(op.nodeId);
    ui.openPopover({ kind: 'groupLabel', id: op.nodeId, step: 'construction', query: '' });
  }
}

function openSplit(id: Id) {
  const v = currentView();
  const p = v ? partOf(v, id) : undefined;
  if (p?.node.kind !== 'leaf') return false;
  useUi.getState().select(id);
  dispatch({ type: 'OPEN_SPLIT', wordIndex: p.wordIndex });
  return true;
}

function openImplicit(id: Id) {
  const v = currentView();
  if (!v || !partOf(v, id)) return false;
  closeMenus();
  useUi.getState().select(id);
  useUi.getState().openPopover({ kind: 'implicit', id });
  return true;
}

/** Erase what the cursor is on; the cursor stays nearby when the node goes. */
export function eraseAt(key: string) {
  const view = currentView();
  const apply = useDoc.getState().apply;
  const ui = useUi.getState();
  if (!view) return;
  const g = graph;
  const here = g?.byKey.get(key);
  let after: string | null = key;
  if (isHole(key)) {
    apply({ op: 'slot.remove', edgeId: key.slice(5) });
    after = here?.parent ?? null;
  } else if (isArc(key)) {
    apply({ op: 'relation.remove', relationId: key.slice(4) });
    after = null;
  } else {
    const node = view.doc.nodes[key];
    if (node?.kind === 'composition') after = here?.head ?? here?.children[0] ?? null;
    else if (node?.kind === 'implicit') after = g?.order[(here?.index ?? 1) - 1] ?? null;
    apply(eraseOp(view, key));
  }
  if (after !== key) ui.select(after);
}

function relateTo(target: string) {
  const ui = useUi.getState();
  if (!ui.pending || !isNodeKey(target)) return;
  if (ui.pending === target) return;
  ui.select(target);
  ui.openPopover({ kind: 'relation', from: ui.pending, to: target, query: '' });
}

/** Shift- or Ctrl-click: the node joins (or leaves) the selection. With nothing selected yet, the
 * cursor's node is the first member. The selection keeps whatever it already holds (a visual
 * range included) and stops extending with motions. */
function addToSelection(key: string) {
  const ui = useUi.getState();
  if (!graph || !isNodeKey(key)) return;
  const cursor = ui.selected;
  const start = ui.picked.length ? ui.picked : isNodeKey(cursor) && cursor !== key ? [cursor] : [];
  const v = toggleNode(graph, { anchor: null, on: start, off: [] }, null, key);
  ui.select(key);
  useUi.setState({ mode: 'visual', visual: v, picked: visualPicks(graph, v, key) });
}

/**
 * What a click (or Enter) on a node does. A hole waiting is filled first; a relate source takes
 * this node as its target; a waiting tool acts once and springs back; otherwise the node's menu
 * opens (part: type → role; group: construction → role; hole: fill).
 */
export function activate(key: string, mods: { add?: boolean; key?: boolean } = {}) {
  const ui = useUi.getState();
  // A finished part's menu opens on Enter, or on a click when it was already the cursor before
  // the press (focus on pointerdown selects it first, so `selected` alone can't tell).
  const again = mods.key ? ui.selected === key : selectedAtPress === key;
  const view = currentView();
  if (!view) return;
  // While the ṣarf pass runs a word goes to it (§2c CLICK_PART); it never opens the labelling.
  if (passOn()) {
    if (isNodeKey(key) && partOf(view, key)) dispatchPass({ type: 'CLICK_PART', id: key });
    focusPass();
    return;
  }
  const apply = useDoc.getState().apply;
  if (mods.add) {
    addToSelection(key);
    return;
  }
  if (isHole(key)) {
    if (ui.tool === 'erase') {
      eraseAt(key);
      springBack();
      return;
    }
    const edge = key.slice(5);
    ui.select(key);
    ui.setFilling(ui.filling === edge ? null : edge);
    return;
  }
  if (isArc(key)) {
    if (ui.tool === 'erase') {
      eraseAt(key);
      springBack();
    } else ui.select(key);
    return;
  }
  // A hole is waiting: this node fills it (any tool).
  if (ui.filling) {
    apply(fillSlotOp(ui.filling, key));
    ui.setFilling(null);
    ui.select(key);
    return;
  }
  if (ui.pending) {
    relateTo(key);
    return;
  }
  const group = isGroupNode(view, key);
  switch (ui.tool) {
    case 'select':
      if (ui.mode === 'visual') leaveVisual();
      ui.closePopover();
      if (group) {
        if (useFlow.getState().popover?.phase === 'enter') dispatch({ type: 'CLOSE' });
        ui.select(key);
        ui.openPopover({ kind: 'groupLabel', id: key, step: 'construction', query: '' });
      } else dispatch({ type: 'CLICK_PART', id: key, again });
      return;
    case 'split':
      if (openSplit(key)) springBack();
      return;
    case 'group':
      ui.select(key);
      ui.togglePick(key);
      nodeEl(key)?.focus({ preventScroll: true });
      return;
    case 'relate':
      ui.select(key);
      ui.setPending(key);
      return;
    case 'implicit':
      if (!group && openImplicit(key)) springBack();
      return;
    case 'erase':
      eraseAt(key);
      springBack();
      return;
  }
}

/**
 * The toolbar's tools are one-shot verbs: on the cursor (or the selection) they act at once and
 * Select stays on; with nothing to act on they wait for one click, then spring back.
 */
export function toolbarTool(t: Tool, reframe = false) {
  const ui = useUi.getState();
  const cursor = ui.selected;
  cancelGroupAdvance();
  // A tool is the labelling's: the ṣarf pass ends first.
  endPass();
  if (t === 'select') {
    ui.setTool('select');
    dispatch({ type: 'TOOL', tool: 'select' });
    return;
  }
  if (t === 'group' && ui.picked.length > 0) {
    makeGroup(ui.picked);
    return;
  }
  if (isNodeKey(cursor) && t !== 'group') {
    if (t === 'split' && openSplit(cursor)) return;
    if (t === 'implicit' && openImplicit(cursor)) return;
    if (t === 'relate') {
      closeMenus();
      ui.setPending(cursor);
      return;
    }
    if (t === 'erase') {
      eraseAt(cursor);
      return;
    }
  } else if (cursor && t === 'erase') {
    eraseAt(cursor);
    return;
  }
  ui.setTool(t);
  dispatch({ type: 'TOOL', tool: t });
  if (t === 'group' && reframe && graph) {
    // The bracket we just labelled may have sent the cursor to the outer sentence. Bring the
    // adjacent word row back for picking, without adding any word to the selection.
    const from = groupReturn && groupReturn.sentence === cursor ? groupReturn.group : null;
    moveCursor(groupPickStart(graph, cursor, from));
  }
}

function setType(t: WordType) {
  const ui = useUi.getState();
  const v = currentView();
  if (!v || !isNodeKey(ui.selected) || !partOf(v, ui.selected)) return;
  dispatch({ type: 'TOOLBAR_TYPE', wordType: t, open: true });
}

function roleMenu() {
  const ui = useUi.getState();
  const v = currentView();
  const id = ui.selected;
  if (!v || !isNodeKey(id)) return;
  if (isGroupNode(v, id)) {
    const step = v.parentOf.get(id) ? 'role' : 'construction';
    ui.openPopover({ kind: 'groupLabel', id, step, query: '' });
  } else dispatch({ type: 'OPEN_ROLE', id });
}

function constructionMenu() {
  const ui = useUi.getState();
  const v = currentView();
  const id = ui.selected;
  if (!v || !isNodeKey(id) || !isGroupNode(v, id)) return;
  ui.openPopover({ kind: 'groupLabel', id, step: 'construction', query: '' });
}

function repeatLast() {
  const ui = useUi.getState();
  const last = ui.lastEdit;
  const id = ui.selected;
  const view = currentView();
  if (!last || !view || !isNodeKey(id)) {
    announce(last ? 'Nothing to repeat it on.' : 'Nothing to repeat yet.');
    return;
  }
  const fns = repeatOps(view, id, last);
  if (!fns.length) {
    announce('Already labelled so.');
  }
  for (const f of fns) {
    const v = currentView();
    if (v) useDoc.getState().apply(f(v));
  }
  const after = currentView();
  if (!after || !graph) return;
  announce(`${surfaceText(after, after.resolve(id))}: repeated.`);
  const next = nextTodo(graph, after, id, 1, last.kind === 'part' ? 'parts' : 'groups');
  if (next) moveCursor(next);
}

/** Would the node's hint be on screen: its top-left corner (where the hint sits) inside the
 * diagram's scroller (a wide diagram scrolls sideways) and the window? */
function onScreen(key: string): boolean {
  const el = nodeEl(key);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const box = el.closest('[data-diagram-scroller]')?.getBoundingClientRect();
  const left = Math.max(box?.left ?? 0, 0);
  const right = Math.min(box?.right ?? window.innerWidth, window.innerWidth);
  return (
    r.left >= left - 1 && r.left + HINT_ROOM <= right && r.top >= 0 && r.top < window.innerHeight
  );
}
/** Room a one-letter hint needs, in px. */
const HINT_ROOM = 16;

function startHints() {
  const ui = useUi.getState();
  if (!graph || graph.order.length === 0) return;
  const hints = hintsFor(graph, onScreen);
  if (hints.size === 0) return;
  ui.setVim({
    hints,
    hintTyped: '',
    hintReturn: ui.mode === 'visual' ? 'visual' : 'normal',
    mode: 'hints',
  });
}

function onHintKey(e: KeyLike & { preventDefault: () => void }) {
  const ui = useUi.getState();
  if (e.key === 'Escape') {
    e.preventDefault();
    ui.setVim({ mode: ui.hintReturn, hints: null, hintTyped: '' });
    return;
  }
  const c = hintChar(e);
  if (!c || !ui.hints) return;
  e.preventDefault();
  const typed = ui.hintTyped + c;
  const r = hintStep(ui.hints, typed);
  if ('typing' in r) {
    ui.setVim({ hintTyped: typed });
    return;
  }
  ui.setVim({ mode: ui.hintReturn, hints: null, hintTyped: '' });
  if ('match' in r) moveCursor(r.match);
}

/** The editor's mode, the ṣarf pass included. */
const modeNow = () => displayMode({ ...useUi.getState(), form: passOn() });

function onEscape() {
  const ui = useUi.getState();
  const flow = useFlow.getState();
  const passAdvancing = usePass.getState().phase === 'advancing';
  const act = escAction({
    advancing: !!flow.advancing || groupAdvancing() || passAdvancing,
    menuOpen: menuOpen(),
    mode: modeNow(),
    toolWaiting: ui.tool !== 'select',
    selected: !!ui.selected,
  });
  switch (act) {
    case 'cancelAdvance':
      cancelGroupAdvance();
      if (flow.advancing) dispatch({ type: 'CANCEL_ADVANCE' });
      if (passAdvancing) {
        dispatchPass({ type: 'CANCEL_ADVANCE' });
        focusPass();
        return;
      }
      focusNode(ui.selected);
      return;
    case 'closeMenu':
      closeMenus();
      focusHome();
      return;
    case 'endForm':
      endPass();
      return;
    case 'leaveHints':
      ui.setVim({ mode: ui.hintReturn, hints: null, hintTyped: '' });
      return;
    case 'leaveFill':
      ui.setFilling(null);
      return;
    case 'leaveRelate':
      ui.setPending(null);
      springBack();
      return;
    case 'leaveVisual':
      leaveVisual();
      springBack();
      return;
    case 'leaveTool':
      ui.setTool('select');
      dispatch({ type: 'TOOL', tool: 'select' });
      return;
    case 'deselect':
      dispatch({ type: 'DESELECT' });
      return;
    case 'none':
      return;
  }
}

function doUndo(redoIt: boolean) {
  cancelGroupAdvance();
  passUndo();
  if (redoIt) redo();
  else undo();
  dispatch({ type: 'UNDO' });
}

export interface KeyContext {
  /** ‹ / › in the toolbar: go to another sentence (null when there is none). */
  goPrev: (() => void) | null;
  goNext: (() => void) | null;
}

const MOTIONS: Partial<Record<KeyId, Motion>> = {
  left: 'left',
  right: 'right',
  next: 'next',
  prev: 'prev',
  down: 'down',
  up: 'up',
  first: 'first',
  last: 'last',
  nextTodo: 'nextTodo',
  prevTodo: 'prevTodo',
  extendLeft: 'left',
  extendRight: 'right',
};

/** Runs one shortcut (the global handler has already decided it applies). */
export function runKey(id: KeyId, ctx: KeyContext) {
  const ui = useUi.getState();
  const view = currentView();
  const cursor = ui.selected;
  const motion = MOTIONS[id];
  if (motion) {
    if (!graph || !view) return;
    if ((id === 'extendLeft' || id === 'extendRight') && ui.mode !== 'visual') {
      startVisual();
    }
    const to = move(graph, view, cursor, motion, ui.cameFrom);
    if (to) moveCursor(to, motion);
    return;
  }
  switch (id) {
    case 'jump':
      startHints();
      return;
    case 'enter': {
      const mode = displayMode(ui);
      if (mode === 'visual') makeGroup();
      else if (cursor) activate(cursor, { key: true });
      else if (graph && view) moveCursor(move(graph, view, null, 'nextTodo'));
      return;
    }
    case 'ism':
    case 'fiil':
    case 'harf':
      setType(id);
      return;
    case 'role':
      roleMenu();
      return;
    case 'construction':
      constructionMenu();
      return;
    case 'repeat':
      repeatLast();
      return;
    case 'split':
      if (isNodeKey(cursor)) openSplit(cursor);
      return;
    case 'implied':
      if (isNodeKey(cursor)) openImplicit(cursor);
      return;
    case 'relate':
      if (ui.pending) relateTo(cursor ?? '');
      else if (isNodeKey(cursor)) ui.setPending(cursor);
      return;
    case 'visual':
      if (ui.mode === 'visual') leaveVisual();
      else startVisual();
      return;
    case 'toggle': {
      if (!graph || !cursor) return;
      const base: Visual = ui.mode === 'visual' ? ui.visual : { ...NO_VISUAL };
      const v = toggleNode(graph, base, cursor, cursor);
      useUi.setState({ mode: 'visual', visual: v, picked: visualPicks(graph, v, cursor) });
      return;
    }
    case 'group':
      makeGroup();
      return;
    case 'erase':
      if (cursor) eraseAt(cursor);
      return;
    case 'collapse':
      if (view && isNodeKey(cursor) && isGroupNode(view, cursor)) ui.toggleCollapsed(cursor);
      return;
    case 'undo':
      doUndo(false);
      return;
    case 'redo':
      doUndo(true);
      return;
    case 'inspector': {
      // A hole is inspected through its group.
      const id =
        cursor && view && isHole(cursor) ? (graph?.byKey.get(cursor)?.parent ?? null) : cursor;
      if (canInspect(view, id)) ui.toggleInspector();
      return;
    }
    case 'notes': {
      const p = view && isNodeKey(cursor) ? partOf(view, cursor) : undefined;
      if (p && bankOf(p)) ui.toggleNotes();
      return;
    }
    case 'prevSentence':
      ctx.goPrev?.();
      return;
    case 'nextSentence':
      ctx.goNext?.();
      return;
    case 'keys':
      ui.setVim({ keySheet: true });
      return;
    case 'sarf':
      // `t` does nothing while the label popover is open (§2c); a running pass ends.
      if (useFlow.getState().popover?.phase === 'enter') return;
      togglePass();
      return;
    case 'formPick':
    case 'formLeft':
    case 'formRight':
    case 'formNextRow':
    case 'formPrevRow':
    case 'formEnter':
    case 'formClear':
    case 'formSkip':
    case 'formPrevWord':
      // The card acts on its own keys; pressed elsewhere (focus left it), they bring focus back.
      flushPass();
      focusPass();
      return;
    case 'escape':
      onEscape();
      return;
    default:
      return;
  }
}

function startVisual() {
  const ui = useUi.getState();
  const cursor = ui.selected;
  if (!graph || !isNodeKey(cursor)) return;
  closeMenus();
  const v: Visual = { anchor: cursor, on: [], off: [] };
  useUi.setState({ mode: 'visual', visual: v, picked: visualPicks(graph, v, cursor) });
}

/** A modal is up (the Info modal, the key sheet): no single-key shortcut may fire behind it. */
const modalOpen = modalUp;

/** Inside a card that a phone shows as a modal sheet (the inspector, notes; mobile §2b.1): the
 * card's own rule holds there, as on the desktop (only Ctrl/⌘ undo and redo reach through). */
const inCardSheet = (t: EventTarget | null) =>
  t instanceof Element && !!t.closest('[data-sheet] [data-own-keys]');

/** Enter and Space belong to a focused button or link elsewhere; in the diagram they are ours. */
const ownsEnter = (t: EventTarget | null) =>
  !(t instanceof Element) || t === document.body || !!t.closest('[data-testid="diagram-host"]');

/** The editor's one key handler (registered on window by EditorView). */
export function onEditorKey(e: KeyboardEvent, ctx: KeyContext) {
  if (e.defaultPrevented || (modalOpen() && !inCardSheet(e.target))) return;
  const ui = useUi.getState();
  const { advancing } = useFlow.getState();
  // Until the next root picker appears, don't pick an unseen type or fire a diagram shortcut.
  if (
    advancing &&
    ownsEnter(e.target) &&
    !isField(e.target) &&
    !e.isComposing &&
    !e.altKey &&
    !e.metaKey &&
    !e.ctrlKey
  ) {
    if (e.key === 'Enter' || e.key.length === 1) {
      const view = currentView();
      if (view && nextUnlabelled(view, advancing)) {
        e.preventDefault();
        flushSync(flushAdvance);
        return;
      }
    }
  }
  if (ui.mode === 'hints') {
    onHintKey(e);
    return;
  }
  const def = matchKey(e, modeNow());
  if (!def) return;
  if (isField(e.target)) return;
  // Inside a popover, a menu or a card its own keys win (1 2 3, S, Esc…); only Ctrl/⌘ undo and
  // redo reach through.
  const own =
    e.target instanceof Element &&
    !!e.target.closest('[role="dialog"], [role="menu"], [data-own-keys]');
  const modUndo = (def.id === 'undo' || def.id === 'redo') && (e.ctrlKey || e.metaKey);
  if (own && !modUndo) return;
  if ((def.id === 'enter' || def.id === 'toggle') && !ownsEnter(e.target)) return;
  e.preventDefault();
  if (e.repeat && !def.repeat) return;
  if (useFlow.getState().advancing && def.id === 'undo' && undoLastLabel()) return;
  // The cursor is focus: after Esc cleared the selection, a key on a focused node takes it back.
  const focused =
    e.target instanceof Element ? e.target.closest('[data-nav]')?.getAttribute('data-nav') : null;
  if (def.id !== 'escape' && focused && !ui.selected) ui.select(focused);
  // Anything else but Esc stops a pending advance before it acts (Esc decides for itself).
  if (def.id !== 'escape') {
    cancelGroupAdvance();
    if (useFlow.getState().advancing) dispatch({ type: 'CANCEL_ADVANCE' });
  }
  runKey(def.id, ctx);
}

// Starting the ṣarf pass closes any open label menu (docs/HANDOFF-sarf.md §2c).
setPassHooks({ closeMenus });
