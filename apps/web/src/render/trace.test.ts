import { GEOMETRY, type Scene } from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { groupRegions } from './groupRegions.ts';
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

describe('groupRegions', () => {
  it('boxes every group but the sentence, in the first colour', () => {
    const r = groupRegions(scene);
    expect(r.map((x) => [x.nodeId, x.colour])).toEqual([['g1', 'var(--group-1)']]);
  });

  it('gives a split group one box per run of its words', () => {
    const split = {
      ...scene,
      brackets: [
        bracket('g1', 0, 550, ['t1', 't4'], 1, [
          { x1: 0, x2: 100, dashed: false },
          { x1: 100, x2: 450, dashed: true },
          { x1: 450, x2: 550, dashed: false },
        ]),
        bracket('s', 0, 551, ['g1', 't2', 't3'], 2),
      ],
    } as unknown as Scene;
    expect(groupRegions(split).filter((r) => r.nodeId === 'g1')).toHaveLength(2);
  });
});
