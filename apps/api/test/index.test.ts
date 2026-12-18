import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import type { App } from '../src/app.ts';

// Keep the entry point's server, signals and exit inside the test process.
const { serve, close, end } = vi.hoisted(() => {
  const close = vi.fn();
  const end = vi.fn<() => Promise<void>>();
  const serve = vi.fn(
    (
      options: { fetch: App['fetch']; port: number },
      listening: (info: { port: number }) => void,
    ) => {
      listening({ port: options.port || 4321 });
      return { close };
    },
  );
  return { serve, close, end };
});
vi.mock('@hono/node-server', () => ({ serve }));
vi.mock('@tarkeeb/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tarkeeb/db')>()),
  createDb: () => ({ db: { execute: vi.fn() }, client: { end } }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.resetModules();
});

it.each([
  { host: undefined, port: undefined, expectedPort: 8787, signal: 'SIGINT' },
  { host: '127.0.0.1', port: '0', expectedPort: 0, signal: 'SIGTERM' },
])(
  'serves the API and drains the database before exiting on $signal',
  async ({ host, port, expectedPort, signal }) => {
    const signals = new EventEmitter();
    const exit = vi.fn();
    vi.stubGlobal(
      'process',
      Object.assign(Object.create(process), {
        env: { API_HOST: host, API_PORT: port },
        on: signals.on.bind(signals),
        exit,
      }),
    );
    using log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await import('../src/index.ts');
    const options = serve.mock.calls[0]?.[0];
    expect(options).toMatchObject({ hostname: host, port: expectedPort });
    expect(log).toHaveBeenCalledWith(
      `api listening on http://${host ?? 'localhost'}:${expectedPort || 4321}`,
    );
    const res = await options?.fetch(new Request('http://localhost/api/health'));
    expect(await res?.json()).toEqual({ ok: true, db: 'up' });

    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    end.mockReturnValueOnce(pending);
    signals.emit(signal);
    expect(close).toHaveBeenCalledOnce();
    expect(end).toHaveBeenCalledOnce();
    expect(exit).not.toHaveBeenCalled();
    finish();
    await pending;
    expect(exit).toHaveBeenCalledWith(0);
  },
);
