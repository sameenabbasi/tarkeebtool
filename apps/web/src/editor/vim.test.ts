import {
  type AnalysisDoc,
  applyOp,
  type Measure,
  makeView,
  newDoc,
  type Op,
  partsInOrder,
  scene,
  setRoleOp,
  setTypeOp,
  type View,
} from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { examples } from '../app/examples.ts';
import { buildNav } from './nav.ts';
import {
  displayMode,
  escAction,
  NO_VISUAL,
  repeatOps,
  toggleNode,
  type Visual,
  visualPicks,
} from './vim.ts';

const m: Measure = {
  sentence: (t) => 12 * t.length,
  typeChip: (t) => 7 * t.length,
  roleChip: (t) => 8 * t.length,
  label: (t) => 7 * t.length,
};
const ex01 = examples.ex01 as AnalysisDoc;
const v1 = makeView(ex01);
const g = buildNav(scene(ex01, m, v1), v1);
const n = (i: number) => `ex01:n${i}`;

describe('visual mode', () => {
  it('motions extend a contiguous range from the anchor', () => {
    const v: Visual = { ...NO_VISUAL, anchor: n(1) };
    expect(visualPicks(g, v, n(1))).toEqual([n(1)]);
    expect(visualPicks(g, v, n(3))).toEqual([n(1), n(2), n(3)]);
  });

  it('Space adds a node outside the range and removes one inside it (gaps are fine)', () => {
    let v: Visual = { ...NO_VISUAL, anchor: n(1) };
    v = toggleNode(g, v, n(2), n(4));
    expect(visualPicks(g, v, n(2))).toEqual([n(1), n(2), n(4)]);
    v = toggleNode(g, v, n(2), n(2));
    expect(visualPicks(g, v, n(2))).toEqual([n(1), n(4)]);
    v = toggleNode(g, v, n(2), n(2));
    expect(visualPicks(g, v, n(2))).toEqual([n(1), n(2), n(4)]);
  });

  it('ignores non-groupable targets without dropping earlier picks', () => {
    const v = toggleNode(g, NO_VISUAL, null, n(1));
    expect(toggleNode(g, v, null, 'missing')).toEqual(v);
  });

  it('a click selection has no anchor: only its toggles count', () => {
    let v = toggleNode(g, NO_VISUAL, null, n(4));
    v = toggleNode(g, v, null, n(1));
    expect(visualPicks(g, v, n(3))).toEqual([n(1), n(4)]);
  });
});

describe('the mode pill', () => {
  const base = { mode: 'normal' as const, pending: null, filling: null, picked: [] as string[] };
  it.each([
    [base, 'normal'],
    [{ ...base, mode: 'visual' as const }, 'visual'],
    [{ ...base, picked: ['x'] }, 'visual'],
    [{ ...base, pending: 'x' }, 'relate'],
    [{ ...base, filling: 'e' }, 'fill'],
    [{ ...base, mode: 'hints' as const, filling: 'e' }, 'hints'],
    // The ṣarf pass is a mode of its own: starting it leaves every other.
    [{ ...base, form: true }, 'form'],
    [{ ...base, form: true, mode: 'visual' as const, picked: ['x'] }, 'form'],
    [{ ...base, form: false, pending: 'x' }, 'relate'],
  ])('%o → %s', (s, mode) => {
    expect(displayMode(s)).toBe(mode);
  });
});

describe('Esc steps back one thing at a time', () => {
  const idle = {
    advancing: false,
    menuOpen: false,
    mode: 'normal' as const,
    toolWaiting: false,
    selected: true,
  };
  it.each([
    [{ ...idle, advancing: true, menuOpen: true }, 'cancelAdvance'],
    [{ ...idle, menuOpen: true, mode: 'visual' as const }, 'closeMenu'],
    // The ṣarf pass (docs/HANDOFF-sarf.md §2d): its advance first, then the pass itself.
    [{ ...idle, advancing: true, mode: 'form' as const }, 'cancelAdvance'],
    [{ ...idle, menuOpen: true, mode: 'form' as const }, 'closeMenu'],
    [{ ...idle, mode: 'form' as const }, 'endForm'],
    [{ ...idle, mode: 'form' as const, toolWaiting: true, selected: false }, 'endForm'],
    [{ ...idle, mode: 'hints' as const }, 'leaveHints'],
    [{ ...idle, mode: 'fill' as const }, 'leaveFill'],
    [{ ...idle, mode: 'relate' as const }, 'leaveRelate'],
    [{ ...idle, mode: 'visual' as const }, 'leaveVisual'],
    [{ ...idle, toolWaiting: true }, 'leaveTool'],
    [idle, 'deselect'],
    [{ ...idle, selected: false }, 'none'],
  ])('%o → %s', (c, action) => {
    expect(escAction(c)).toBe(action);
  });
});

describe('. repeats the last labelling', () => {
  let i = 0;
  const doc = newDoc('مِنَ البَيْتِ إِلَى المَسْجِدِ', () => `r${i++}`);
  const parts = partsInOrder(makeView(doc));
  const run = (d: AnalysisDoc, fns: ((v: View) => Op | null)[]) =>
    fns.reduce((x, f) => {
      const op = f(makeView(x));
      return op ? applyOp(x, op).doc : x;
    }, d);

  it('a part gets the type and the role, as two undo steps', () => {
    const id = parts[2]?.id as string;
    const ops = repeatOps(makeView(doc), id, {
      kind: 'part',
      type: 'harf',
      role: 'role/harf_jarr',
    });
    expect(ops).toHaveLength(2);
    const after = partsInOrder(makeView(run(doc, ops))).find((p) => p.id === id);
    expect(after?.type).toBe('harf');
    expect(after?.role).toBe('role/harf_jarr');
  });

  it('skips what is already so', () => {
    const id = parts[0]?.id as string;
    const typed = applyOp(doc, setTypeOp(makeView(doc), id, 'harf') as Op).doc;
    const done = applyOp(typed, setRoleOp(makeView(typed), id, 'role/harf_jarr') as Op).doc;
    const last = { kind: 'part' as const, type: 'harf' as const, role: 'role/harf_jarr' };
    expect(repeatOps(makeView(typed), id, last)).toHaveLength(1);
    expect(repeatOps(makeView(done), id, last)).toHaveLength(0);
  });

  it('does not try to put a part label on a group or a deleted node', () => {
    const last = { kind: 'part', type: 'ism', role: 'role/fail' } as const;
    expect(repeatOps(v1, n(5), last)).toEqual([]);
    expect(repeatOps(v1, 'missing', last)).toEqual([]);
  });

  it('a group gets the construction and the role; a part takes no group edit', () => {
    const group = 'ex01:n5';
    const ops = repeatOps(v1, group, {
      kind: 'group',
      construction: 'cx/jar_majrur',
      role: 'role/mutaalliq',
    });
    expect(ops).toHaveLength(2);
    const after = makeView(run(ex01, ops));
    expect(after.doc.nodes[group]).toMatchObject({ construction: 'cx/jar_majrur' });
    expect(after.parentOf.get(group)?.child.role).toBe('role/mutaalliq');
    expect(
      repeatOps(after, group, {
        kind: 'group',
        construction: 'cx/jar_majrur',
        role: 'role/mutaalliq',
      }),
    ).toEqual([]);
    expect(
      repeatOps(v1, 'ex01:n1', { kind: 'group', construction: 'cx/jar_majrur', role: null }),
    ).toEqual([]);
  });
});
