import { create } from 'zustand';
import { ADVANCE_PAUSE, DUR, prefersReducedMotion } from '../../ui/motion.ts';
import { currentView, useDoc, useUi } from '../store.ts';
import {
  type Effect,
  type FlowEvent,
  initialFlow,
  type LabelFlowState,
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
}

export const useFlow = create<FlowStore>()(() => ({
  popover: initialFlow.popover,
  split: initialFlow.split,
  advancing: initialFlow.advancing,
  both: initialFlow.both,
  announcement: { text: '', n: 0 },
  groupNext: null,
}));

let timer: number | undefined;

const run = (e: Effect) => {
  switch (e.kind) {
    case 'commit': {
      const v = currentView();
      if (v) useDoc.getState().apply(e.op(v));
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
      both: f.both,
    },
    ev,
    view,
  );
  useFlow.setState({
    popover: state.popover,
    split: state.split,
    advancing: state.advancing,
    both: state.both,
  });
  if (state.selectedId !== ui.selected) ui.select(state.selectedId);
  for (const e of effects) run(e);
}

/** Type-ahead: a key meant for the next part arrived during the advance. Finish the advance now
 * (the next popover opens at once), so the key can act on it. True if there was one. */
export function flushAdvance(): boolean {
  if (!useFlow.getState().advancing) return false;
  window.clearTimeout(timer);
  dispatch({ type: 'ADVANCE' });
  return true;
}

/** A fresh sentence: no popover, no pending advance. */
export function resetFlow() {
  window.clearTimeout(timer);
  useFlow.setState({ popover: null, split: null, advancing: null, groupNext: null, both: false });
}
