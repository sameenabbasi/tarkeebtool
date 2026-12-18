import type { ElkEngine, ElkNodeJson } from '@tarkeeb/core';
import type { ElkNode } from 'elkjs/lib/elk-api.js';
import workerUrl from 'elkjs/lib/elk-worker.min.js?url';

type Run = (g: ElkNodeJson) => Promise<ElkNodeJson>;

/** ELK on the main thread: slower to load and it blocks while it lays out, so only a fallback. */
async function inThread(): Promise<Run> {
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js');
  const elk = new ELK();
  return (g) => elk.layout(g as ElkNode) as unknown as Promise<ElkNodeJson>;
}

/** ELK in a web worker, so laying out the map never freezes the page. */
async function inWorker(): Promise<{ run: Run; failed: Promise<never> }> {
  const { default: ELK } = await import('elkjs/lib/elk-api.js');
  let fail: (e: unknown) => void; // The Promise executor assigns this before the worker starts.
  const failed = new Promise<never>((_, reject) => {
    fail = reject;
  });
  // A worker that can't start (blocked, or the file is missing) only says so through `error`.
  failed.catch(() => {});
  const elk = new ELK({
    workerFactory: () => {
      const w = new Worker(workerUrl);
      w.addEventListener('error', (e) => fail(e));
      return w;
    },
  });
  return {
    run: (g) => elk.layout(g as ElkNode) as unknown as Promise<ElkNodeJson>,
    failed,
  };
}

let engine: Promise<ElkEngine> | undefined;

/** The layout engine (one per page): the worker, falling back to the main thread. */
export function elkEngine(): Promise<ElkEngine> {
  engine ??= (async () => {
    let fallback: Promise<Run> | undefined;
    const viaThread = (g: ElkNodeJson) => {
      fallback ??= inThread();
      return fallback.then((run) => run(g));
    };
    const worker = typeof Worker === 'function' ? await inWorker().catch(() => null) : null;
    let broken = !worker;
    return {
      async layout(g) {
        if (broken || !worker) return viaThread(g);
        try {
          return await Promise.race([worker.run(g), worker.failed]);
        } catch {
          broken = true;
          return viaThread(g);
        }
      },
    };
  })();
  return engine;
}
