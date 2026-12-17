import {
  classOf,
  hasBoth,
  type Id,
  isPartDone,
  leaveOutOp,
  nextUnlabelled,
  type Op,
  type Part,
  partOf,
  partsInOrder,
  roleOf,
  setPartClassOp,
  setRoleOp,
  setTypeOp,
  type View,
  type WordType,
} from '@tarkeeb/core';

/**
 * The labelling flow, v3 (docs/labelling-flow-v3.md §7; docs/HANDOFF-labelling-flow.md §3b for
 * the rules it keeps): click a part that is not done → **one label menu**, roles and word types in
 * one search, as *Tasheel al-Nahw* writes one thing in a box → one pick finishes the part and the
 * next part not done opens by itself. "Ask both" (pressed before a pick, kept for the walk) asks
 * the type, then the role, of each part that lacks either, as the full analysis did. Leave out
 * records that a part is done with nothing said. A pure reducer over the current view; effects
 * (spec ops to commit, timers, focus) are carried out by `runtime.ts`.
 */

/** `label`: the one menu. `type`, `role`: Ask both's two steps (and Role ▾, `r`). */
export type Step = 'label' | 'type' | 'role';
export type Phase = 'enter' | 'exit';
export type StepDir = 'none' | 'fwd' | 'back';

export interface LabelPopoverState {
  partId: Id;
  step: Step;
  dir: StepDir;
  phase: Phase;
  /** Role step search. */
  query: string;
}

export interface LabelFlowState {
  selectedId: Id | null;
  popover: LabelPopoverState | null;
  split: { wordIndex: number; phase: Phase; made: boolean } | null;
  /** The part just labelled while the auto-advance timer runs; null when not advancing. */
  advancing: Id | null;
  /** Ask both: each part's type and role are asked, until the walk ends (the menu closes). */
  both: boolean;
}

export const initialFlow: LabelFlowState = {
  selectedId: null,
  popover: null,
  split: null,
  advancing: null,
  both: false,
};

export type FlowEvent =
  /** `again`: the part was already the cursor (a second click, or Enter on it): a finished
   * part's menu opens. A first click on a finished part only selects it. */
  | { type: 'CLICK_PART'; id: Id; again?: boolean }
  | { type: 'CLICK_ROLE_CHIP'; id: Id }
  /** Toolbar Role ▾: the same popover, on the role step (type step if the part has no type). */
  | { type: 'OPEN_ROLE'; id: Id }
  | { type: 'PICK_TYPE'; wordType: WordType }
  /** The toolbar's type switch, or keys 1 2 3 on the cursor (`open`: the role step opens even
   * when the type is unchanged). */
  | { type: 'TOOLBAR_TYPE'; wordType: WordType; open?: boolean }
  /** Esc during the auto-advance: only the advance stops (the selection stays). */
  | { type: 'CANCEL_ADVANCE' }
  | { type: 'BACK' }
  | { type: 'PICK_ROLE'; roleId: string }
  /** A word type picked by name in the label menu (فعل ماض، حرف جر، اسم الإشارة). */
  | { type: 'PICK_CLASS'; classId: string }
  /** Leave the part out on purpose (Space in the empty field; the footer button). */
  | { type: 'LEAVE_OUT' }
  /** The Ask both switch (+ in the empty field). */
  | { type: 'TOGGLE_BOTH' }
  | { type: 'SET_QUERY'; query: string }
  | { type: 'ADVANCE' }
  | { type: 'CLOSE' }
  | { type: 'SPLIT' }
  | { type: 'OPEN_SPLIT'; wordIndex: number }
  | { type: 'SPLIT_MADE' }
  | { type: 'SPLIT_CLOSE' }
  | { type: 'TOOL'; tool: string }
  | { type: 'UNDO' }
  | { type: 'DESELECT' };

export type Effect =
  | { kind: 'commit'; op: (v: View) => Op | null }
  | { kind: 'startAdvance' }
  | { kind: 'cancelAdvance' }
  | { kind: 'focusTile'; id: Id }
  | { kind: 'announce'; text: string };

export interface Result {
  state: LabelFlowState;
  effects: Effect[];
}

const graphemes = new Intl.Segmenter('ar', { granularity: 'grapheme' });
const letterCount = (t: string) => [...graphemes.segment(t)].length;

/**
 * Which step a part's menu opens on: the one label menu; with Ask both, the half it lacks (its
 * type first, as the full analysis always asked).
 */
const stepFor = (v: View, id: Id, both: boolean): Step => {
  if (!both) return 'label';
  const p = partOf(v, id);
  return p?.type ? 'role' : 'type';
};

const open = (v: View, id: Id, both = false): LabelPopoverState => ({
  partId: id,
  step: stepFor(v, id, both),
  dir: 'none',
  phase: 'enter',
  query: '',
});

/** Does the walk still have work on this part? */
const needs = (p: Part, both: boolean) => (both ? !hasBoth(p) : !isPartDone(p));

const isOpen = (s: LabelFlowState) => s.popover !== null && s.popover.phase === 'enter';
const exiting = (p: LabelPopoverState | null) => (p ? { ...p, phase: 'exit' as const } : null);

/** Events that cancel a pending auto-advance (rule 16). */
const CANCELS = new Set<FlowEvent['type']>([
  'CANCEL_ADVANCE',
  'CLICK_PART',
  'CLICK_ROLE_CHIP',
  'OPEN_ROLE',
  'CLOSE',
  'TOOL',
  'UNDO',
  'DESELECT',
  'OPEN_SPLIT',
]);

/** The written word's text, for split (leaves only). */
function wordText(v: View, wordIndex: number): string {
  const segs = Object.values(v.doc.segments)
    .filter((s) => s.wordIndex === wordIndex)
    .sort((a, b) => a.span.start - b.span.start);
  const a = segs[0]?.span.start ?? 0;
  const b = segs.at(-1)?.span.end ?? 0;
  return v.doc.source.text.slice(a, b);
}

/** What the live region and the hint line say once every part is done. */
export const ALL_LABELLED = 'All parts labelled — v to select a group, then g.';
/** Said when the groups' advance leaves the cursor on the sentence's label (A · Vim). */
export const SENTENCE_NEXT =
  'Grouping done? Enter labels the sentence. More to group? Go to a word, then v.';

export function reduce(state: LabelFlowState, ev: FlowEvent, v: View): Result {
  const effects: Effect[] = [];
  let s = state;

  // Rule 16: anything the learner does while the advance is pending cancels it first.
  if (s.advancing && CANCELS.has(ev.type)) {
    effects.push({ kind: 'cancelAdvance' });
    s = { ...s, advancing: null, popover: exiting(s.popover) };
  }

  const done = (next: LabelFlowState): Result => ({ state: next, effects });

  /** A part got its label (or was left out): say so, then the advance (rules 7–9). The next part
   * is looked for in the view before the commit, so the one just finished is passed over. */
  const finish = (id: Id, said: string): Result => {
    const nextId = nextUnlabelled(v, id, { both: s.both });
    const nextPart = nextId ? partOf(v, nextId) : undefined;
    const then = nextPart
      ? `Next: ${nextPart.text}${s.both ? `, its ${nextPart.type ? 'role' : 'type'}` : ''}.`
      : 'All parts labelled.';
    effects.push({ kind: 'announce', text: `${said} ${then}` });
    effects.push({ kind: 'startAdvance' });
    return done({ ...s, popover: exiting(s.popover), advancing: id });
  };

  switch (ev.type) {
    case 'CLICK_PART': {
      const p = partOf(v, ev.id);
      if (!p) return done(s);
      if (isOpen(s) && s.popover?.partId === p.id) return done(s);
      if (!needs(p, s.both)) {
        // Rules 3 and 12: a finished part is only selected; a second click (or Enter) on the
        // selected part opens its menu, to change its label or add the other half (no timer).
        if (ev.again && !isOpen(s)) {
          return done({ ...s, popover: { ...open(v, p.id, s.both), step: 'label' } });
        }
        return done({ ...s, selectedId: p.id, popover: exiting(s.popover) });
      }
      // Rules 1, 2 and 11 (an open popover glides: same element, new part, no step animation).
      return done({ ...s, selectedId: p.id, popover: open(v, p.id, s.both), split: null });
    }

    case 'CLICK_ROLE_CHIP':
    case 'OPEN_ROLE': {
      const p = partOf(v, ev.id);
      if (!p) return done(s);
      // Rule 4: the role menu, typed or not (a role alone is a finished label).
      return done({ ...s, selectedId: p.id, popover: { ...open(v, p.id), step: 'role' } });
    }

    case 'PICK_TYPE': {
      // Rule 5.
      const pop = s.popover;
      if (pop?.step !== 'type' && pop?.step !== 'label') return done(s);
      const id = pop.partId;
      effects.push({ kind: 'commit', op: (x) => setTypeOp(x, id, ev.wordType) });
      const p = partOf(v, id);
      // Ask both: the role comes next (today's type → role). Otherwise the type is the label.
      if (pop.step === 'type' || (s.both && !p?.role)) {
        return done({ ...s, popover: { ...pop, step: 'role', dir: 'fwd', query: '' } });
      }
      return finish(
        id,
        `${p?.text ?? ''}: ${{ ism: 'اسم', fiil: 'فعل', harf: 'حرف' }[ev.wordType]}.`,
      );
    }

    case 'TOOLBAR_TYPE': {
      // The toolbar's type switch edits the type; 1 2 3 on the cursor (`open`) label the part by
      // its type, as a pick in the menu: the advance follows if it was not done. Ask both goes on
      // to the role step.
      const id = s.selectedId;
      const p = id ? partOf(v, id) : undefined;
      if (!id || !p) return done(s);
      effects.push({ kind: 'commit', op: (x) => setTypeOp(x, id, ev.wordType) });
      const pop = s.popover?.partId === id && isOpen(s) ? s.popover : null;
      const roleNext = s.both && !(p.type === ev.wordType && p.role);
      if (roleNext) {
        return done({
          ...s,
          popover: pop
            ? { ...pop, step: 'role', dir: pop.step === 'role' ? 'none' : 'fwd', query: '' }
            : { ...open(v, id), step: 'role' },
        });
      }
      if (!ev.open) return done(s);
      if (!isPartDone(p)) {
        return finish(id, `${p.text}: ${{ ism: 'اسم', fiil: 'فعل', harf: 'حرف' }[ev.wordType]}.`);
      }
      return done({ ...s, popover: exiting(s.popover) });
    }

    case 'BACK': {
      // Rule 6: no data change. Only Ask both has a step to go back to.
      const pop = s.popover;
      if (pop?.step !== 'role' || !s.both) return done(s);
      return done({ ...s, popover: { ...pop, step: 'type', dir: 'back', query: '' } });
    }

    case 'TOGGLE_BOTH': {
      const both = !s.both;
      const pop = s.popover;
      effects.push({
        kind: 'announce',
        text: both ? 'Ask both: the type, then the role, of each part.' : 'One label per part.',
      });
      if (!pop || !isOpen(s)) return done({ ...s, both });
      // The open menu follows: a part lacking a half goes to that step; else the one menu.
      const p = partOf(v, pop.partId);
      const step: Step = both && p && !hasBoth(p) ? (p.type ? 'role' : 'type') : 'label';
      return done({
        ...s,
        both,
        popover: { ...pop, step, dir: step === pop.step ? 'none' : 'fwd', query: '' },
      });
    }

    case 'PICK_CLASS': {
      const pop = s.popover;
      const p = pop ? partOf(v, pop.partId) : undefined;
      const cls = classOf(ev.classId);
      if (!pop || !p || !cls) return done(s);
      const id = p.id;
      effects.push({ kind: 'commit', op: (x) => setPartClassOp(x, id, ev.classId) });
      // Ask both with no role yet: the role comes next.
      if (s.both && !p.role) {
        return done({ ...s, popover: { ...pop, step: 'role', dir: 'fwd', query: '' } });
      }
      return finish(id, `${p.text}: ${cls.ar}.`);
    }

    case 'LEAVE_OUT': {
      const pop = s.popover;
      const p = pop ? partOf(v, pop.partId) : undefined;
      if (!pop || !p) return done(s);
      const id = p.id;
      // Only a part with nothing recorded (core refuses otherwise): nothing is lost by it.
      if (p.wordClass || p.role) return done(s);
      effects.push({ kind: 'commit', op: (x) => leaveOutOp(x, id, true) });
      return finish(id, `${p.text}: left out.`);
    }

    case 'SET_QUERY':
      return done(s.popover ? { ...s, popover: { ...s.popover, query: ev.query } } : s);

    case 'PICK_ROLE': {
      // Rule 7. Any role may be chosen: fit is advice, never a block (spec §14).
      const pop = s.popover;
      const p = pop ? partOf(v, pop.partId) : undefined;
      const role = roleOf(ev.roleId);
      if (!pop || !p || !role) return done(s);
      const id = p.id;
      effects.push({ kind: 'commit', op: (x) => setRoleOp(x, id, ev.roleId) });
      return finish(id, `${p.text}: ${role.ar}.`);
    }

    case 'ADVANCE': {
      // Rules 8 and 9 (the role is already committed: `v` is the view after it).
      const from = s.advancing;
      if (!from) return done(s);
      const next = nextUnlabelled(v, from, { both: s.both });
      if (next) {
        return done({ ...s, advancing: null, selectedId: next, popover: open(v, next, s.both) });
      }
      // Grouping never opens by itself (A · Vim): the learner picks what to group. A finished
      // sentence is announced by the editor, which moves focus to Next (EditorView).
      effects.push({ kind: 'announce', text: ALL_LABELLED });
      return done({ ...s, advancing: null, popover: null, selectedId: from });
    }

    case 'CANCEL_ADVANCE':
      // Rule 16 already stopped the timer above; nothing else changes.
      return done(s);

    case 'CLOSE': {
      // Rule 10: the selection stays; focus returns to the part.
      const pop = s.popover;
      if (!pop) return done(s);
      if (pop.phase === 'enter') effects.push({ kind: 'focusTile', id: pop.partId });
      // Ask both lasts for the walk: closing the menu ends it.
      return done({ ...s, popover: exiting(pop), both: false });
    }

    case 'SPLIT': {
      // Rule 13.
      const pop = s.popover;
      if (pop?.step !== 'type' && pop?.step !== 'label') return done(s);
      const p = partOf(v, pop.partId);
      if (p?.node.kind !== 'leaf' || letterCount(wordText(v, p.wordIndex)) < 2) return done(s);
      return done({
        ...s,
        popover: exiting(pop),
        split: { wordIndex: p.wordIndex, phase: 'enter', made: false },
      });
    }

    case 'OPEN_SPLIT':
      if (letterCount(wordText(v, ev.wordIndex)) < 1) return done(s);
      return done({
        ...s,
        popover: exiting(s.popover),
        split: { wordIndex: ev.wordIndex, phase: 'enter', made: false },
      });

    case 'SPLIT_MADE':
      return done(s.split ? { ...s, split: { ...s.split, made: true } } : s);

    case 'SPLIT_CLOSE': {
      // Rules 14 and 15: after cuts, the type step opens on the word's first unlabelled part.
      const sp = s.split;
      if (!sp) return done(s);
      const closed = { ...s, split: null };
      const first = partsInOrder(v).find(
        (x) => x.node.kind === 'leaf' && x.wordIndex === sp.wordIndex && needs(x, s.both),
      );
      if (sp.made && first) {
        return done({ ...closed, selectedId: first.id, popover: open(v, first.id, s.both) });
      }
      return done(closed);
    }

    case 'TOOL':
      // Rule 17.
      if (ev.tool === 'select') return done(s);
      return done({ ...s, popover: exiting(s.popover), split: null });

    case 'UNDO': {
      // Rule 18: close at once (no exit animation); keep the selection if the node still exists.
      const keep = s.selectedId && v.doc.nodes[s.selectedId] ? s.selectedId : null;
      return done({ ...s, popover: null, split: null, selectedId: keep });
    }

    case 'DESELECT':
      return done({
        ...s,
        selectedId: null,
        popover: exiting(s.popover),
        split: null,
        both: false,
      });
  }
}
