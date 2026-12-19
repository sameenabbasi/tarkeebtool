import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { download } from '../ui/download.ts';
import { api, whenSignedOut } from './api.ts';
import { publicOrigin, watchNative } from './mobile.ts';

const device = vi.hoisted(() => ({
  platform: 'android',
  request: vi.fn(),
  prepareExport: vi.fn(),
  share: vi.fn(),
  listeners: new Map<string, (data?: unknown) => void>(),
  minimizeApp: vi.fn(),
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => device.platform !== 'web',
    getPlatform: () => device.platform,
  },
  registerPlugin: (name: string) => (name === 'Tarkeeb' ? device : undefined),
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: (event: string, listener: () => void) => device.listeners.set(event, listener),
    minimizeApp: device.minimizeApp,
  },
}));
vi.mock('@capacitor/share', () => ({ Share: { share: device.share } }));

beforeEach(() => {
  device.platform = 'android';
  device.listeners.clear();
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe('bundled API transport', () => {
  it('sends only API paths, verbs and JSON text; no web fetch or session headers', async () => {
    const account = { user: { id: '42', username: 'talib' } };
    device.request
      .mockResolvedValueOnce({ status: 200, body: JSON.stringify(account) })
      .mockResolvedValueOnce({ status: 200, body: JSON.stringify(account) })
      .mockResolvedValueOnce({ status: 204, body: '' });
    await expect(api.signIn('talib', 'عبارة مرور')).resolves.toEqual(account);
    await expect(api.me()).resolves.toEqual(account);
    await expect(api.signOut()).resolves.toBeUndefined();
    expect(device.request.mock.calls).toEqual([
      [
        {
          path: '/api/auth/login',
          method: 'POST',
          body: JSON.stringify({ username: 'talib', password: 'عبارة مرور' }),
        },
      ],
      [{ path: '/api/auth/me', method: 'GET' }],
      [{ path: '/api/auth/logout', method: 'POST' }],
    ]);
    expect(device.request.mock.calls[1]?.[0]).not.toHaveProperty('body');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('uses the existing session-expired handling and surfaces server and network failures', async () => {
    const expired = vi.fn();
    whenSignedOut(expired);
    device.request
      .mockResolvedValueOnce({ status: 401, body: '{"message":"Sign in again"}' })
      .mockResolvedValueOnce({ status: 502, body: 'Bad gateway' })
      .mockRejectedValueOnce(new Error('offline'));
    await expect(api.books()).rejects.toMatchObject({ status: 401, message: 'Sign in again' });
    expect(expired).toHaveBeenCalledOnce();
    await expect(api.books()).rejects.toMatchObject({ status: 502, message: 'HTTP 502' });
    await expect(api.books()).rejects.toThrow('offline');
    expect(fetch).not.toHaveBeenCalled();
  });
});

it('leaves web lifecycle and the public origin alone', () => {
  device.platform = 'web';
  watchNative(vi.fn());
  expect(device.listeners.size).toBe(0);
  expect(publicOrigin()).toBe(window.location.origin);
});

it('flushes on iOS pause, not resume, without installing an Android Back handler', () => {
  device.platform = 'ios';
  const save = vi.fn();
  watchNative(save);
  watchNative(vi.fn());
  expect(device.listeners.has('backButton')).toBe(false);
  device.listeners.get('pause')?.();
  device.listeners.get('resume')?.();
  expect(save).toHaveBeenCalledOnce();
});

it('uses the router and sheets’ history for Android Back, minimizing only at the root', async () => {
  vi.resetModules();
  const { watchNative } = await import('./mobile.ts');
  const back = vi.spyOn(history, 'back').mockImplementation(() => {});
  watchNative(vi.fn());
  device.listeners.get('backButton')?.({ canGoBack: true });
  expect(back).toHaveBeenCalledOnce();
  expect(device.minimizeApp).not.toHaveBeenCalled();
  device.listeners.get('backButton')?.({ canGoBack: false });
  expect(back).toHaveBeenCalledOnce();
  expect(device.minimizeApp).toHaveBeenCalledOnce();
});

it('shares the exported Arabic file, not a blob URL, and points SVG links at the public site', async () => {
  const uri = 'file:///cache/exports/grammar.svg';
  device.prepareExport.mockResolvedValue({ uri });
  await download('grammar.svg', '<svg>فاعل</svg>', 'image/svg+xml');
  expect(device.prepareExport).toHaveBeenCalledWith({
    name: 'grammar.svg',
    text: '<svg>فاعل</svg>',
  });
  expect(device.share).toHaveBeenCalledWith({ files: [uri], title: 'grammar.svg' });
  expect(publicOrigin()).toBe('https://tarkeeb.nasirk.ca');
});

it('lets the learner cancel sharing quietly but reports export failure', async () => {
  const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
  device.prepareExport
    .mockResolvedValueOnce({ uri: 'file:///cache/exports/notes.txt' })
    .mockRejectedValueOnce(new Error('out of space'));
  device.share.mockRejectedValueOnce(new Error('Share canceled'));
  await download('notes.txt', 'كتاب', 'text/plain');
  expect(alert).not.toHaveBeenCalled();
  await download('notes.txt', 'كتاب', 'text/plain');
  expect(device.share).toHaveBeenCalledOnce();
  expect(alert).toHaveBeenCalledWith(expect.stringContaining('notes.txt'));
});
