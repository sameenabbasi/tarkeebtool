import { create } from 'zustand';
import { ADVANCE_PAUSE, DUR, prefersReducedMotion } from '../../ui/motion.ts';
import { announce } from '../label/runtime.ts';
import { currentView, useDoc, useUi } from '../store.ts';
import {
  initialPass,
  type PassEffect,
  type PassEvent,
  passRunning,
  reduce,
  type SarfPassState,
} from './sarfPass.ts';

/**
 * The ṣarf pass at run time, as `label/runtime.ts` is for the labelling flow: its state (not in
 * undo history), the dispatcher that runs the reducer (`sarfPass.ts`) and carries out its effects
 * (commit an op, announce, move the cursor, the advance and close timers). The cursor stays in
 * `useUi.selected`: the pass moves it word by word, so the diagram follows and the Inspector shows
 * the same word.
 */
export const usePass = create<SarfPassState>()(() => initialPass);

/** What the editor lends the pass (vimRuntime registers them, so this module imports none of it):
 * closing the label menus when the pass starts. */
const hooks = { closeMenus: () => {} };
export function setPassHooks(h: Partial<typeof hooks>) {
  Object.assign(hooks, h);
}

/** On a phone the pass's sheet slides away (150), elsewhere its card pops out (100). */
let phoneExit = false;
export const setPassPhone = (phone: boolean) => {
  phoneExit = phone;
};

let advanceTimer: number | undefined;
let closeTimer: number | undefined;

const focusTile = (id: string) =>
  requestAnimationFrame(() => {
    // Only if focus is lost or still in the leaving card: never over a key that moved it since.
    const a = document.activeElement;
    const lost = !a || a === document.body || !a.isConnected || !!a.closest('[inert]');
    if (lost || a.closest('[data-sarf-pass]')) {
      document.querySelector<HTMLElement>(`[data-nav="${CSS.escape(id)}"]`)?.focus();
    }
  });

const run = (e: PassEffect) => {
  switch (e.kind) {
    case 'commit': {
      const v = currentView();
      const op = v ? e.op(v) : null;
      // A change of the document sends SYNC (below); a refused one changes nothing, so say so.
      if (!op || !useDoc.getState().apply(op)) dispatchPass({ type: 'SYNC', committed: false });
      return;
    }
    case 'announce':
      announce(e.text);
      return;
    case 'select':
      useUi.getState().select(e.id);
      return;
    case 'closeMenus':
      hooks.closeMenus();
      return;
    case 'startAdvance': {
      window.clearTimeout(advanceTimer);
      // Exit (100) + pause (80) = 180 ms, as the labelling flow's (§5e C, timeline S-A).
      const ms = prefersReducedMotion() ? 0 : DUR.fast + ADVANCE_PAUSE;
      advanceTimer = window.setTimeout(() => dispatchPass({ type: 'ADVANCE' }), ms);
      return;
    }
    case 'cancelAdvance':
      window.clearTimeout(advanceTimer);
      return;
    case 'startClose': {
      window.clearTimeout(advanceTimer);
      window.clearTimeout(closeTimer);
      const ms = prefersReducedMotion() ? 0 : phoneExit ? DUR.brisk : DUR.fast;
      closeTimer = window.setTimeout(() => dispatchPass({ type: 'CLOSED' }), ms);
      return;
    }
    case 'focusTile':
      focusTile(e.id);
      return;
  }
};

export function dispatchPass(ev: PassEvent) {
  const view = currentView();
  if (!view) return;
  if (ev.type === 'START') window.clearTimeout(closeTimer);
  const { state, effects } = reduce(usePass.getState(), ev, view);
  usePass.setState(state, true);
  for (const e of effects) run(e);
}

/** The pass is on a word (asking, or advancing from one). */
export const passOn = () => passRunning(usePass.getState());

/** `t`, the toolbar's toggle, ⋯ › Word forms: start from the cursor, or end a running pass. */
export function togglePass() {
  if (passOn()) dispatchPass({ type: 'END' });
  else dispatchPass({ type: 'START', cursor: useUi.getState().selected });
}

/** Ends a running pass (a drag down, the phone's Back, a tool, a label menu opening). */
export function endPass() {
  if (passOn()) dispatchPass({ type: 'END' });
}

/** Undo or redo is about to run: the pass stays on its word (an advance stops). */
export function passUndo() {
  if (passOn()) dispatchPass({ type: 'UNDO' });
}

/** A key meant for the next word arrived during the advance: the next word comes now. True if
 * there was an advance to finish. */
export function flushPass(): boolean {
  if (usePass.getState().phase !== 'advancing') return false;
  window.clearTimeout(advanceTimer);
  dispatchPass({ type: 'ADVANCE' });
  return true;
}

/** Focus into the pass: its focused row (the card or the sheet takes it while rows swap). */
export function focusPass(): boolean {
  const box = document.querySelector<HTMLElement>('[data-sarf-pass]:not([inert])');
  if (!box) return false;
  const row = usePass.getState().row;
  const stop =
    (row &&
      box.querySelector<HTMLElement>(
        `[data-pass-row="${CSS.escape(row)}"]:not([inert]) [tabindex="0"]`,
      )) ||
    box.querySelector<HTMLElement>('[data-pass-focus]');
  (stop ?? box).focus({ preventScroll: true });
  return true;
}

// The rows are computed again after every change of the document (§2c): a pick's commit, an
// undo, the Inspector beside the card. Once the pass is through, "Word forms: done." stays on the
// hint line until the learner edits or moves on.
const doneSeen = () => {
  const p = usePass.getState();
  if (p.done && p.phase === 'off') usePass.setState({ done: false });
};
useDoc.subscribe((s, prev) => {
  if (s.doc === prev.doc) return;
  if (passOn()) dispatchPass({ type: 'SYNC' });
  else doneSeen();
});
useUi.subscribe((s, prev) => {
  if (s.selected !== prev.selected) doneSeen();
});

/** A fresh sentence: no pass, no timers. */
export function resetPass() {
  window.clearTimeout(advanceTimer);
  window.clearTimeout(closeTimer);
  usePass.setState(initialPass, true);
}
