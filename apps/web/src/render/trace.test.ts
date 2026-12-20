import { GEOMETRY, type Scene } from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { constructionColours, oneLabelScene } from './studyView.ts';
import { traceSet } from './trace.ts';

/** قرأ الطالب كتاب النحو: words t1…t4 right to left; g1 = مركب إضافي (t3, t4); s = the
 * sentence (t1, t2, g1). Only what trace and the regions read is filled in. */
const tile = (nodeId: string, x: number) => ({ nodeId, x, width: 100 });
const box = (x: number) => ({ text: '', x, y: 300, width: 80, height: 34 });
const bracket = (
  nodeId: string,
  x1: number,
  x2: number,
  members: string[],
  level: number,
  pieces = [{ x1, x2, dashed: false }],
) => ({
  nodeId,
  x1,
  x2,
  y: 280,
  level,
  pieces,
  drops: members.map((m) => ({ nodeId: m, x: 0, y1: 0, y2: 0 })),
  label: box((x1 + x2) / 2 - 40),
  role: null,
  holes: [],
  anchor: { x: (x1 + x2) / 2, y: 340 },
});
const scene = {
  geo: GEOMETRY.standard,
  top: 0,
  tiles: [tile('t4', 0), tile('t3', 150), tile('t2', 300), tile('t1', 450)],
  brackets: [bracket('g1', 0, 250, ['t3', 't4'], 1), bracket('s', 0, 550, ['t1', 't2', 'g1'], 2)],
} as unknown as Scene;

describe('traceSet', () => {
  it('lights a مضاف with its partner, its group and the sentence', () => {
    expect([...traceSet(scene, 't3')].sort()).toEqual(['g1', 's', 't3', 't4']);
  });

  it('at the top level lights only the word and the sentence, so the rest fades', () => {
    expect([...traceSet(scene, 't2')].sort()).toEqual(['s', 't2']);
  });

  it('lights a group with everything inside it', () => {
    expect([...traceSet(scene, 'g1')].sort()).toEqual(['g1', 's', 't3', 't4']);
  });
});

describe('constructionColours', () => {
  it('gives the parts of one construction its colour, and a construction inside it another', () => {
    const c = constructionColours(scene);
    // The sentence's parts (t1, t2 and the group g1) share the sentence's colour…
    expect(c.of('t1')).toBe('var(--group-1)');
    expect(c.of('g1')).toBe('var(--group-1)');
    // …g1's own parts wear g1's, a different one; the sentence, with no parent, wears its own.
    expect(c.of('t3')).toBe('var(--group-2)');
    expect(c.of('t4')).toBe('var(--group-2)');
    expect(c.of('s')).toBe('var(--group-1)');
    expect(c.own('g1')).toBe('var(--group-2)');
  });
});

describe('oneLabelScene', () => {
  it('shows a group with a role by its role alone, and the parent line starts under it', () => {
    const withRole = {
      ...scene,
      rows: [
        { id: 'words', y: 0 },
        { id: 'type', y: 0 },
      ],
      brackets: scene.brackets.map((b) =>
        b.nodeId === 'g1' ? { ...b, role: { ...box(0), text: 'مفعول به', width: 96, y: 340 } } : b,
      ),
    } as unknown as Scene;
    const { S, roleLabelled } = oneLabelScene(withRole);
    const g1 = S.brackets.find((b) => b.nodeId === 'g1');
    expect(g1?.label.text).toBe('مفعول به');
    expect(g1?.role).toBeNull();
    expect([...roleLabelled]).toEqual(['g1']);
    const drop = S.brackets.find((b) => b.nodeId === 's')?.drops.find((d) => d.nodeId === 'g1');
    expect(drop?.y1).toBe((g1?.label.y ?? 0) + (g1?.label.height ?? 0));
    expect(S.rows.map((r) => r.id)).toEqual(['words']);
  });
});
