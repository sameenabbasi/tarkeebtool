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
  it('gives a group one colour for its bracket, label and parts, and its role chip the parent’s', () => {
    const c = constructionColours(scene);
    // The sentence: its own colour, worn by its words (t1, t2) and by g1's role chip.
    expect(c.own('s')).toBe('var(--group-1)');
    expect(c.of('t1')).toBe('var(--group-1)');
    expect(c.of('g1')).toBe('var(--group-1)');
    // g1 (inside the sentence, so overlapping it) gets another, worn by its words.
    expect(c.own('g1')).toBe('var(--group-2)');
    expect(c.of('t3')).toBe('var(--group-2)');
    expect(c.of('t4')).toBe('var(--group-2)');
  });

  it('never gives two overlapping groups one colour, related or not', () => {
    // Seven groups stacked over the same words: the first six all differ.
    const stacked = {
      ...scene,
      brackets: Array.from({ length: 7 }, (_, k) => ({
        ...(scene.brackets[0] as object),
        nodeId: `b${k}`,
        drops: k ? [{ nodeId: `b${k - 1}`, x: 0, y1: 0, y2: 0 }] : [],
      })),
    } as unknown as Scene;
    const c = constructionColours(stacked);
    const firstSix = Array.from({ length: 6 }, (_, k) => c.own(`b${k}`));
    expect(new Set(firstSix).size).toBe(6);
  });
});

describe('oneLabelScene', () => {
  it('drops the class row’s caption and keeps every group label and role', () => {
    const withRows = {
      ...scene,
      rows: [
        { id: 'words', y: 0 },
        { id: 'type', y: 0 },
      ],
    } as unknown as Scene;
    const S = oneLabelScene(withRows);
    expect(S.rows.map((r) => r.id)).toEqual(['words']);
    expect(S.brackets).toBe(withRows.brackets);
  });
});
