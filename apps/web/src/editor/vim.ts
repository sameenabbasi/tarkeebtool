import {
  type Id,
  type Op,
  partOf,
  setRoleOp,
  setTypeOp,
  type TermId,
  type View,
  type WordType,
} from '@tarkeeb/core';
import type { Mode } from './keymap.ts';
import { type NavGraph, rangeBetween } from './nav.ts';

/**
 * The cursor flow's modes as pure functions (labelling flow v2 · A · Vim; state machine in
 * docs/HANDOFF-labelling-flow.md §3b). Unit-tested in vim.test.ts; vimRuntime.ts carries them out.
 */

/**
 * Visual mode's selection: a contiguous range from `anchor` to the cursor (reading order), plus
 * nodes toggled on, minus nodes toggled off (Space; gaps are fine). A Shift/Ctrl-click selection
 * has no anchor: only its toggles.
 */
export interface Visual {
  anchor: string | null;
  on: readonly string[];
  off: readonly string[];
}

export const NO_VISUAL: Visual = { anchor: null, on: [], off: [] };

/** Nodes that can be grouped: parts, folded groups and groups (not holes or relation labels). */
const groupable = (g: NavGraph, k: string) => {
  const kind = g.byKey.get(k)?.kind;
  return kind === 'part' || kind === 'folded' || kind === 'group';
};

/** The selection, in reading order. */
export function visualPicks(g: NavGraph, v: Visual, cursor: string | null): string[] {
  const range = v.anchor && cursor ? rangeBetween(g, v.anchor, cursor) : [];
  const keys = new Set([...range.filter((k) => !v.off.includes(k)), ...v.on]);
  return g.order.filter((k) => keys.has(k) && groupable(g, k));
}

/** Space: the node goes in if it is out, out if it is in. */
export function toggleNode(g: NavGraph, v: Visual, cursor: string | null, key: string): Visual {
  if (!groupable(g, key)) return v;
  if (visualPicks(g, v, cursor).includes(key)) {
    return { ...v, on: v.on.filter((k) => k !== key), off: [...v.off, key] };
  }
  return { ...v, on: [...v.on, key], off: v.off.filter((k) => k !== key) };
}

/** What the mode pill shows and which keys apply. Relate and fill come from the editor's state
 * (a relate source, a hole waiting), so a pointer user's Relate tool shows the same pill. Form:
 * the ṣarf pass is on a word (docs/HANDOFF-sarf.md §2c); starting it leaves every other mode. */
export function displayMode(s: {
  mode: 'normal' | 'visual' | 'hints';
  pending: Id | null;
  filling: Id | null;
  picked: readonly Id[];
  /** The ṣarf pass is running. */
  form?: boolean;
}): Mode {
  if (s.form) return 'form';
  if (s.mode === 'hints') return 'hints';
  if (s.filling) return 'fill';
  if (s.pending) return 'relate';
  if (s.mode === 'visual' || s.picked.length > 0) return 'visual';
  return 'normal';
}

export type EscAction =
  | 'cancelAdvance'
  | 'closeMenu'
  | 'endForm'
  | 'leaveHints'
  | 'leaveFill'
  | 'leaveRelate'
  | 'leaveVisual'
  | 'leaveTool'
  | 'deselect'
  | 'none';

/** Esc steps back one thing at a time: the pending advance (only that; the labelling flow's or the
 * ṣarf pass's), the open menu, the ṣarf pass, the mode, a waiting tool, then the selection. */
export function escAction(c: {
  advancing: boolean;
  menuOpen: boolean;
  mode: Mode;
  toolWaiting: boolean;
  selected: boolean;
}): EscAction {
  if (c.advancing) return 'cancelAdvance';
  if (c.menuOpen) return 'closeMenu';
  switch (c.mode) {
    case 'form':
      return 'endForm';
    case 'hints':
      return 'leaveHints';
    case 'fill':
      return 'leaveFill';
    case 'relate':
      return 'leaveRelate';
    case 'visual':
      return 'leaveVisual';
    case 'normal':
      break;
  }
  if (c.toolWaiting) return 'leaveTool';
  return c.selected ? 'deselect' : 'none';
}

/** The last labelling edit, for `.`: a part's type and role, or a group's construction and role. */
export type LastEdit =
  | { kind: 'part'; type: WordType; role: TermId }
  | { kind: 'group'; construction: TermId | null; role: TermId | null };

/**
 * The ops `.` applies to a node: each its own undo step (type, then role; construction, then
 * role), skipping what is already so. Empty when the edit doesn't fit the node's kind.
 */
export function repeatOps(view: View, id: Id, last: LastEdit): ((v: View) => Op | null)[] {
  const node = view.doc.nodes[id];
  if (!node) return [];
  if (last.kind === 'part') {
    const p = partOf(view, id);
    if (!p) return [];
    const out: ((v: View) => Op | null)[] = [];
    if (p.type !== last.type) out.push((v) => setTypeOp(v, id, last.type));
    if (p.role !== last.role || p.type !== last.type) out.push((v) => setRoleOp(v, id, last.role));
    return out;
  }
  if (node.kind !== 'composition') return [];
  const out: ((v: View) => Op | null)[] = [];
  if (node.construction !== last.construction) {
    out.push(() => ({ op: 'construction.set', nodeId: id, construction: last.construction }));
  }
  const edge = view.parentOf.get(id);
  if (last.role && edge && edge.child.role !== last.role) {
    out.push((v) => setRoleOp(v, id, last.role));
  }
  return out;
}
