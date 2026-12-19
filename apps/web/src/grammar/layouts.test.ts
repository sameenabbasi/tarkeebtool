import { applyOverlay, type ElkNodeJson, registry } from '@tarkeeb/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { elkEngine } from './elk.ts';
import { layoutAhead, layoutFor } from './layouts.ts';
import { noneOpen } from './mapState.ts';
import { closedFocus } from './search.ts';

// Preserve the graph and its folds, without computing coordinates in the worker.
vi.mock('./elk.ts', () => ({ elkEngine: vi.fn() }));
const layout = vi.fn(async (graph: ElkNodeJson) => graph);
beforeEach(() => {
  layout.mockClear();
  vi.mocked(elkEngine).mockResolvedValue({ layout });
});
afterEach(() => applyOverlay([]));

it('shares pending work across equivalent folds and separates different map and focus folds', async () => {
  const map = { kind: 'map' } as const;
  const open = layoutFor(map, { families: new Set(['fam/umda', 'fam/fudla']), classes: 'all' });
  expect(layoutFor(map, { families: new Set(['fam/fudla', 'fam/umda']) })).toBe(open);
  const folded = await layoutFor(map, noneOpen());
  expect((await open).nodes.length).toBeGreaterThan(folded.nodes.length);
  const focus = { kind: 'focus', id: 'role/maful_bih' } as const;
  const closed = await layoutFor(focus, closedFocus());
  const expanded = await layoutFor(focus, { ...closedFocus(), cats: new Set(['cat/jumla']) });
  expect(expanded.nodes.length).toBeGreaterThan(closed.nodes.length);
  const overview = layoutFor({ kind: 'overview' });
  expect(layoutFor({ kind: 'overview' }, noneOpen())).toBe(overview);
  await overview;
  expect(layout).toHaveBeenCalledTimes(5);
});

it('redraws the full map for changed learner terms but reuses a layout for an unchanged overlay', async () => {
  const map = { kind: 'map' } as const;
  const term = { id: 'user/role/example', kind: 'role', ar: 'تجربة' } as const;
  const base = await layoutFor(map);
  expect(base.nodes.some((n) => n.node.id === term.id)).toBe(false);
  applyOverlay([term]);
  const updated = await layoutFor(map);
  expect(updated.nodes.find((n) => n.node.id === term.id)?.node.ar).toBe(term.ar);
  applyOverlay([term]);
  expect(await layoutFor(map)).toBe(updated);
  applyOverlay([{ ...term, ar: 'تغيير' }]);
  expect((await layoutFor(map)).nodes.find((n) => n.node.id === term.id)?.node.ar).toBe('تغيير');
});

it('runs one guess at a time, promotes a hover once, bounds the queue and retries failures on demand', async () => {
  const views = registry.constructions
    .slice(0, 14)
    .map(({ id }) => ({ kind: 'construction', id }) as const);
  const first = { kind: 'sarf' } as const;
  let fail!: (reason: Error) => void;
  layout.mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        fail = reject;
      }),
  );
  layoutAhead(first);
  layoutAhead(first);
  for (const view of views) layoutAhead(view);
  const hover = views[3];
  if (!hover) throw new Error('Missing construction');
  layoutAhead(hover, undefined, true);
  const pending = layoutFor(first);
  await vi.waitFor(() => expect(layout).toHaveBeenCalledOnce());
  fail(new Error('layout failed'));
  await expect(pending).rejects.toThrow('layout failed');
  await vi.waitFor(() => expect(layout).toHaveBeenCalledTimes(13));
  const order = layout.mock.calls.slice(1).map(([g]) => g.children?.[0]?.id);
  expect(order).toEqual([
    hover.id,
    ...views
      .slice(0, 12)
      .filter((v) => v !== hover)
      .map((v) => v.id),
  ]);
  await layoutFor(hover);
  expect(layout).toHaveBeenCalledTimes(13);
  expect((await layoutFor(first)).nodes.length).toBeGreaterThan(0);
  expect(layout).toHaveBeenCalledTimes(14);
});
