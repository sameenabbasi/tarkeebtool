import type { ElkNodeJson } from '@tarkeeb/core';
import { afterEach, expect, it, vi } from 'vitest';

// A fresh page gets a new engine, including the decision whether to use a worker.
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const graph = () => ({ id: 'root', children: [{ id: 'term', width: 50, height: 20 }] });

it.each(['unsupported', 'blocked'])('uses bundled ELK when workers are %s', async (mode) => {
  class BlockedWorker {
    constructor() {
      throw new DOMException('Worker blocked', 'SecurityError');
    }
  }
  vi.stubGlobal('Worker', mode === 'blocked' ? BlockedWorker : undefined);
  const { elkEngine } = await import('./elk.ts');
  const engine = await elkEngine();
  const placed = await engine.layout(graph());
  expect(placed.children?.[0]).toMatchObject({
    id: 'term',
    x: expect.any(Number),
    y: expect.any(Number),
  });
  expect(placed.width).toBeGreaterThanOrEqual(50);
});

it('reuses the worker, retries a stranded request on the main thread and stays there after an error', async () => {
  const requests = vi.fn();
  let broken = false;
  // Answer the real elk-api worker messages, or signal a script load failure without a reply.
  class LayoutWorker extends EventTarget {
    onmessage?: (event: MessageEvent) => void;
    postMessage({ cmd, id, graph }: { cmd: string; id: number; graph?: ElkNodeJson }) {
      if (cmd === 'layout') {
        requests(graph);
        if (broken) {
          this.dispatchEvent(new Event('error'));
          return;
        }
      }
      this.onmessage?.(
        new MessageEvent('message', { data: { id, data: { ...graph, width: 123 } } }),
      );
    }
  }
  vi.stubGlobal('Worker', LayoutWorker);
  const { elkEngine } = await import('./elk.ts');
  const engine = await elkEngine();
  expect(await elkEngine()).toBe(engine);
  expect((await engine.layout(graph())).width).toBe(123);
  broken = true;
  for (const id of ['stranded', 'next']) {
    const placed = await engine.layout({ ...graph(), id });
    expect(placed.id).toBe(id);
    expect(placed.children?.[0]?.x).toEqual(expect.any(Number));
  }
  expect(requests).toHaveBeenCalledTimes(2);
});
