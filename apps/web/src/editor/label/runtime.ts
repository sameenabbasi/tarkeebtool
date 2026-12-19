import { partOf, type Step } from '@tarkeeb/core';
import { create } from 'zustand';
import { ADVANCE_PAUSE, DUR, prefersReducedMotion } from '../../ui/motion.ts';
import { currentView, useDoc, useUi } from '../store.ts';
import {
  type Effect,
  type FlowEvent,
  initialFlow,
  type LabelFlowState,
  type LabelPopoverState,
  reduce,
} from './labelFlow.ts';

/**
 * The label flow's UI slice (not in undo history) and the dispatcher that runs the reducer and
 * carries out its effects. The selection itself stays in `useUi.selected`, which the rest of the
 * editor reads; the dispatcher keeps the two in step.
 */
interface FlowStore extends Omit<LabelFlowState, 'selectedId'> {
  /** Polite live-region text; `n` changes so the same text is announced again. */
  announcement: { text: string; n: number };
  /** The group the groups' advance will open next (vimRuntime.groupLabelled), while it waits: a
   * phone's sheet stays up for it. Null when nothing is pending, or what comes next opens no menu. */
  groupNext: string | null;
  labelEdit: { id: string; step: Step; notice: string | null; from?: LabelPopoverState } | null;
}

export const useFlow = create<FlowStore>()(() => ({
  popover: initialFlow.popover,
  split: initialFlow.split,
  advancing: initialFlow.advancing,
  resume: initialFlow.resume,
  labelEdit: null,
  announcement: { text: '', n: 0 },
  groupNext: null,
}));

let timer: number | undefined;

const run = (e: Effect, popover: LabelPopoverState | null) => {
  switch (e.kind) {
    case 'commit': {
      const v = currentView();
      if (!v) return;
      const previous = partOf(v, e.id);
      const op = e.op(v);
      if (!op || !useDoc.getState().apply(op)) return;
      const step = useDoc.getState().past.at(-1);
      if (!step) return;
      const after = currentView();
      const current = after && partOf(after, e.id);
      // Report the losses from the actual type/class op, not a guessed warning for each pick.
      const facts =
        op.op === 'batch' &&
        (op.label === 'type' || op.label === 'class') &&
        op.ops.some((x) => x.op === 'attr.set' && x.attr !== 'attr/unlabelled');
      const role = previous?.role && !current?.role;
      const lost =
        role && facts
          ? 'the previous role and incompatible facts'
          : role
            ? 'the previous role'
            : facts
              ? 'incompatible facts'
              : null;
      const notice = lost ? `Changing the word type cleared ${lost}.` : null;
      const from = popover?.partId === e.id && popover.phase === 'enter' ? popover : undefined;
      useFlow.setState({ labelEdit: { id: e.id, step, notice, from } });
      if (notice) announce(notice);
      return;
    }
    case 'startAdvance': {
      window.clearTimeout(timer);
      // Exit (100) + pause (80) = 180 ms; the next picker is fully in by 380 ms (§5e C).
      const ms = prefersReducedMotion() ? 0 : DUR.fast + ADVANCE_PAUSE;
      timer = window.setTimeout(() => dispatch({ type: 'ADVANCE' }), ms);
      return;
    }
    case 'cancelAdvance':
      window.clearTimeout(timer);
      return;
    case 'focusTile': {
      const closing = useFlow.getState().popover;
      // Only if focus is lost or still in the closing popover: never over a key that already
      // moved the cursor (w pressed in the same frame as Esc), nor the menu's opener (Role ▾).
      requestAnimationFrame(() => {
        if (useFlow.getState().popover !== closing) return;
        const a = document.activeElement;
        const lost = !a || a === document.body || !a.isConnected || !!a.closest('[inert]');
        if (lost || a.closest('[role="dialog"]')) {
          document.querySelector<HTMLElement>(`[data-nav="${CSS.escape(e.id)}"]`)?.focus();
        }
      });
      return;
    }
    case 'announce':
      announce(e.text);
      return;
  }
};

/** Says something in the editor's polite live region. */
export function announce(text: string) {
  useFlow.setState((s) => ({ announcement: { text, n: s.announcement.n + 1 } }));
}

export function dispatch(ev: FlowEvent) {
  const view = currentView();
  if (!view) return;
  const f = useFlow.getState();
  const ui = useUi.getState();
  const { state, effects } = reduce(
    {
      selectedId: ui.selected,
      popover: f.popover,
      split: f.split,
      advancing: f.advancing,
      resume: f.resume,
    },
    ev,
    view,
  );
  useFlow.setState({
    popover: state.popover,
    split: state.split,
    advancing: state.advancing,
    resume: state.resume,
  });
  if (state.selectedId !== ui.selected) ui.select(state.selectedId);
  for (const e of effects) run(e, f.popover);
}

/** A fast key reveals the next part without committing an unseen type. */
export function flushAdvance() {
  if (!useFlow.getState().advancing) return;
  window.clearTimeout(timer);
  dispatch({ type: 'ADVANCE' });
}

export function useLastLabel() {
  const edit = useFlow((s) => s.labelEdit);
  const latest = useDoc((s) => s.past.at(-1));
  return latest === edit?.step ? edit : null;
}

/** Undo just the last label if it is still the newest edit, and let the learner try it again. */
export function undoLastLabel(): boolean {
  const edit = useFlow.getState().labelEdit;
  const doc = useDoc.getState();
  if (!edit || edit.step !== doc.past.at(-1)) return false;
  doc.undo();
  useFlow.setState({ labelEdit: null });
  dispatch({ type: 'LABEL_UNDONE', id: edit.id, from: edit.from });
  announce('Last label undone.');
  return true;
}

/** A fresh sentence: no popover, no pending advance. */
export function resetFlow() {
  window.clearTimeout(timer);
  useFlow.setState({ ...initialFlow, groupNext: null, labelEdit: null });
}
