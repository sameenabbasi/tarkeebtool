import {
  classOf,
  type Id,
  isPartDone,
  leaveOutOp,
  nextUnlabelled,
  type Op,
  type Part,
  partOf,
  partsInOrder,
  roleOf,
  rootClass,
  setPartClassOp,
  setRoleOp,
  setTypeOp,
  type View,
  type WordType,
} from '@tarkeeb/core';

export type Step = 'type' | 'label' | 'class' | 'role' | 'review';
export type StepDir = 'none' | 'fwd' | 'back';

export interface LabelPopoverState {
  partId: Id;
  step: Step;
  dir: StepDir;
  phase: 'enter' | 'exit';
  query: string;
  back?: 'type' | 'label';
  /** Entry from an unlabelled part continues to the next one; editing an old label stays put. */
  walk: boolean;
}

export interface LabelFlowState {
  selectedId: Id | null;
  popover: LabelPopoverState | null;
  split: { wordIndex: number; phase: 'enter' | 'exit'; made: boolean } | null;
  advancing: Id | null;
  /** The exact question suspended while the learner reviews another label. */
  resume: LabelPopoverState | null;
}

export const initialFlow: LabelFlowState = {
  selectedId: null,
  popover: null,
  split: null,
  advancing: null,
  resume: null,
};

export type FlowEvent =
  | { type: 'CLICK_PART'; id: Id; again?: boolean }
  | { type: 'CLICK_ROLE_CHIP' | 'OPEN_ROLE'; id: Id }
  | { type: 'REVIEW_LABELS' }
  | { type: 'REVIEW_PART'; id: Id }
  | { type: 'RESUME' }
  | { type: 'LABEL_UNDONE'; id: Id; from?: LabelPopoverState }
  | { type: 'PICK_TYPE'; wordType: WordType }
  | { type: 'TOOLBAR_TYPE'; wordType: WordType; open?: boolean }
  | { type: 'PICK_CLASS'; classId: string }
  | { type: 'PICK_ROLE'; roleId: string }
  | { type: 'SKIP' }
  | { type: 'LEAVE_OUT' }
  | { type: 'BACK' }
  | { type: 'SET_QUERY'; query: string }
  | { type: 'ADVANCE' }
  | { type: 'CANCEL_ADVANCE' }
  | { type: 'CLOSE' }
  | { type: 'SPLIT' }
  | { type: 'OPEN_SPLIT'; wordIndex: number }
  | { type: 'SPLIT_MADE' }
  | { type: 'SPLIT_CLOSE' }
  | { type: 'TOOL'; tool: string }
  | { type: 'UNDO' }
  | { type: 'DESELECT' };

export type Effect =
  | { kind: 'commit'; id: Id; op: (v: View) => Op | null }
  | { kind: 'startAdvance' }
  | { kind: 'cancelAdvance' }
  | { kind: 'focusTile'; id: Id }
  | { kind: 'announce'; text: string };

interface Result {
  state: LabelFlowState;
  effects: Effect[];
}

const graphemes = new Intl.Segmenter('ar', { granularity: 'grapheme' });
export const canSplitPart = (part: Part) =>
  part.node.kind === 'leaf' && [...graphemes.segment(part.text)].length > 1;
export const canLeaveOut = (part: Part) => !isPartDone(part);

const open = (part: Part, walk = !isPartDone(part)): LabelPopoverState => ({
  partId: part.id,
  step: part.type ? 'label' : 'type',
  dir: 'none',
  phase: 'enter',
  query: '',
  back: part.type ? 'type' : undefined,
  walk,
});

const exiting = (pop: LabelPopoverState | null) => pop && { ...pop, phase: 'exit' as const };

const CANCELS = new Set<FlowEvent['type']>([
  'CANCEL_ADVANCE',
  'CLICK_PART',
  'CLICK_ROLE_CHIP',
  'OPEN_ROLE',
  'TOOLBAR_TYPE',
  'LABEL_UNDONE',
  'CLOSE',
  'TOOL',
  'UNDO',
  'DESELECT',
  'OPEN_SPLIT',
]);

export const ALL_LABELLED = 'All parts labelled.';

export function reduce(state: LabelFlowState, ev: FlowEvent, view: View): Result {
  const effects: Effect[] = [];
  let s = state;
  if (s.advancing && CANCELS.has(ev.type)) {
    effects.push({ kind: 'cancelAdvance' });
    s = { ...s, advancing: null, popover: exiting(s.popover) };
  }
  const pop = s.popover?.phase === 'enter' ? s.popover : null;
  const part = pop ? partOf(view, pop.partId) : undefined;
  const done = (next: LabelFlowState = s): Result => ({ state: next, effects });

  const close = () => {
    if (pop) effects.push({ kind: 'focusTile', id: pop.partId });
    return done({ ...s, popover: exiting(s.popover), resume: null });
  };
  const finish = (p: LabelPopoverState) => {
    if (s.resume && part) return done({ ...s, popover: open(part, false) });
    if (!p.walk) return close();
    effects.push({ kind: 'startAdvance' });
    return done({ ...s, popover: exiting(p), advancing: p.partId });
  };
  const ask = (p: LabelPopoverState, step: 'label' | 'class' | 'role', said: string) => {
    effects.push({ kind: 'announce', text: said });
    return done({
      ...s,
      selectedId: p.partId,
      popover: { ...p, step, back: step === 'label' ? 'type' : 'label', query: '', dir: 'fwd' },
    });
  };

  switch (ev.type) {
    case 'CLICK_PART': {
      const p = partOf(view, ev.id);
      if (!p || pop?.partId === p.id) return done();
      if (!s.resume && isPartDone(p) && (!ev.again || pop)) {
        return done({ ...s, selectedId: p.id, popover: exiting(s.popover) });
      }
      return done({
        ...s,
        selectedId: p.id,
        popover: open(p, !s.resume && !isPartDone(p)),
        split: null,
      });
    }
    case 'CLICK_ROLE_CHIP':
    case 'OPEN_ROLE': {
      const p = partOf(view, ev.id);
      return p
        ? done({
            ...s,
            selectedId: p.id,
            popover: { ...open(p, false), step: 'role', back: undefined },
          })
        : done();
    }
    case 'PICK_TYPE':
    case 'TOOLBAR_TYPE': {
      const p =
        ev.type === 'PICK_TYPE' ? part : s.selectedId ? partOf(view, s.selectedId) : undefined;
      if (!p || (ev.type === 'PICK_TYPE' && pop?.step !== 'type')) return done();
      const current = pop?.partId === p.id && pop.step !== 'review' ? pop : null;
      effects.push({ kind: 'commit', id: p.id, op: (v) => setTypeOp(v, p.id, ev.wordType) });
      if (ev.type === 'TOOLBAR_TYPE' && !ev.open && !current && isPartDone(p)) return done();
      return ask(current ?? open(p), 'label', `${p.text}: ${classOf(`class/${ev.wordType}`)?.ar}.`);
    }
    case 'PICK_CLASS': {
      const cls = classOf(ev.classId);
      // To change roots, go back to the three-way picker before refining the class.
      if (
        !part?.type ||
        !cls?.parent ||
        rootClass(cls.id) !== part.type ||
        (pop?.step !== 'label' && pop?.step !== 'class')
      )
        return done();
      effects.push({ kind: 'commit', id: part.id, op: (v) => setPartClassOp(v, part.id, cls.id) });
      const said = `${part.text}: ${cls.ar}.`;
      if (pop.step === 'label') return ask(pop, 'role', said);
      effects.push({ kind: 'announce', text: said });
      return finish(pop);
    }
    case 'PICK_ROLE': {
      const role = roleOf(ev.roleId);
      if (!part || !role || (pop?.step !== 'label' && pop?.step !== 'role')) return done();
      if (part.role !== role.id) {
        effects.push({ kind: 'commit', id: part.id, op: (v) => setRoleOp(v, part.id, role.id) });
      }
      const said = `${part.text}: ${role.ar}.`;
      if (pop.step === 'label') return ask(pop, 'class', said);
      effects.push({ kind: 'announce', text: said });
      return finish(pop);
    }
    case 'BACK':
      return pop?.back
        ? done({
            ...s,
            popover: {
              ...pop,
              step: pop.back,
              back: pop.back === 'label' ? 'type' : undefined,
              dir: 'back',
              query: '',
            },
          })
        : done();
    case 'SKIP':
      return pop && (pop.step === 'label' || pop.back === 'label') ? finish(pop) : done();
    case 'LEAVE_OUT':
      if (!part || pop?.step !== 'type' || !canLeaveOut(part)) return done();
      effects.push({ kind: 'commit', id: part.id, op: (v) => leaveOutOp(v, part.id, true) });
      effects.push({ kind: 'announce', text: `${part.text}: left out.` });
      return finish(pop);
    case 'SET_QUERY':
      return pop ? done({ ...s, popover: { ...pop, query: ev.query } }) : done();

    case 'REVIEW_LABELS':
      return pop
        ? done({
            ...s,
            resume: s.resume ?? pop,
            popover: { ...pop, step: 'review', back: undefined, dir: 'none', query: '' },
          })
        : done();
    case 'REVIEW_PART': {
      const p = partOf(view, ev.id);
      return s.resume && pop?.step === 'review' && p && isPartDone(p)
        ? done({ ...s, selectedId: p.id, popover: open(p, false) })
        : done();
    }
    case 'RESUME':
      return s.resume
        ? done({ ...s, resume: null, selectedId: s.resume.partId, popover: s.resume })
        : done();
    case 'LABEL_UNDONE': {
      const p = partOf(view, ev.id);
      if (!p) return done();
      const reopen = state.popover?.phase === 'enter' || state.advancing;
      return done({ ...s, selectedId: p.id, popover: reopen ? (ev.from ?? open(p)) : null });
    }
    case 'ADVANCE': {
      const from = s.advancing;
      if (!from) return done();
      const next = nextUnlabelled(view, from);
      const p = next ? partOf(view, next) : undefined;
      if (p) {
        effects.push({ kind: 'announce', text: `Next: ${p.text}.` });
        return done({ ...s, advancing: null, selectedId: p.id, popover: open(p) });
      }
      effects.push({ kind: 'announce', text: ALL_LABELLED });
      return done({ ...s, advancing: null, popover: null });
    }
    case 'CANCEL_ADVANCE':
      return done({ ...s, resume: null });
    case 'CLOSE':
      return close();

    case 'SPLIT':
      if (!part || pop?.step !== 'type' || s.resume || !canSplitPart(part)) return done();
      return done({
        ...s,
        popover: exiting(pop),
        split: { wordIndex: part.wordIndex, phase: 'enter', made: false },
      });
    case 'OPEN_SPLIT':
      if (!Object.values(view.doc.segments).some((seg) => seg.wordIndex === ev.wordIndex))
        return done();
      return done({
        ...s,
        popover: exiting(s.popover),
        split: { wordIndex: ev.wordIndex, phase: 'enter', made: false },
      });
    case 'SPLIT_MADE':
      return s.split ? done({ ...s, split: { ...s.split, made: true } }) : done();
    case 'SPLIT_CLOSE': {
      const split = s.split;
      const first =
        split?.made &&
        partsInOrder(view).find(
          (p) => p.node.kind === 'leaf' && p.wordIndex === split.wordIndex && !isPartDone(p),
        );
      return first
        ? done({ ...s, split: null, selectedId: first.id, popover: open(first) })
        : done({ ...s, split: null });
    }
    case 'TOOL':
      return ev.tool === 'select'
        ? done()
        : done({ ...s, popover: exiting(s.popover), split: null, resume: null });
    case 'UNDO':
      return done({
        ...s,
        popover: null,
        split: null,
        selectedId: s.selectedId && view.doc.nodes[s.selectedId] ? s.selectedId : null,
        resume: null,
      });
    case 'DESELECT':
      return done({
        ...s,
        selectedId: null,
        popover: exiting(s.popover),
        split: null,
        resume: null,
      });
  }
}
