import { describe, expect, it } from 'vitest';
import { historyFromLog, type LogEntry } from '../src/ops/history.ts';
import type { Op } from '../src/ops/ops.ts';

const op = (n: number): Op => ({ op: 'relation.remove', relationId: `r${n}` });
const entry = (seq: number, kind: LogEntry['kind'], n: number): LogEntry => ({
  seq,
  kind,
  op: op(n),
  inverse: op(-n),
});

describe('history from the op log', () => {
  it('replays do, undo and redo into the same stacks the editor had', () => {
    const h = historyFromLog([
      entry(1, 'do', 1),
      entry(2, 'do', 2),
      entry(3, 'undo', 2),
      entry(4, 'do', 3),
      entry(5, 'do', 4),
      entry(6, 'undo', 4),
      entry(7, 'undo', 3),
      entry(8, 'redo', 3),
    ]);
    expect(h.past.map((s) => s.op)).toEqual([op(1), op(3)]);
    expect(h.future.map((s) => s.op)).toEqual([op(4)]);
  });
  it('ignores unmatched undo and redo entries without manufacturing steps', () => {
    const h = historyFromLog([entry(1, 'undo', 1), entry(2, 'do', 2), entry(3, 'redo', 1)]);
    expect(h).toEqual({ past: [{ op: op(2), inverse: op(-2) }], future: [] });
  });
  it('is order-independent of the input array and keeps only the newest steps', () => {
    const h = historyFromLog([entry(2, 'do', 2), entry(1, 'do', 1), entry(3, 'do', 3)], 2);
    expect(h.past.map((s) => s.op)).toEqual([op(2), op(3)]);
  });
});
