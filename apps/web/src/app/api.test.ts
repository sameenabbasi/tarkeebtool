import { newDoc, type UserTerm } from '@tarkeeb/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, whenSignedOut } from './api.ts';

const fetchApi = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchApi.mockReset();
  vi.stubGlobal('fetch', fetchApi);
});
afterEach(() => vi.unstubAllGlobals());

describe('API requests', () => {
  it.each([
    ['/auth/me', api.me],
    ['/books', api.books],
    ['/books/one%2Ftwo/sentences/3', () => api.sentence('one/two', 3)],
    ['/books/one%2Ftwo/progress', () => api.progress('one/two')],
    ['/analyses/s1', () => api.analysis('s1')],
    ['/analyses/role-usage', api.roleUsage],
    ['/terms', api.terms],
    ['/vocab/counts', api.vocabCounts],
    ['/vocab/verbs', () => api.vocab('verbs')],
    ['/vocab/isms/e1', () => api.vocabEntry('isms', 'e1')],
  ] as const)('reads JSON from %s without sending a body', async (path, read) => {
    const data = { source: path };
    fetchApi.mockResolvedValue(Response.json(data));
    await expect(read()).resolves.toEqual(data);
    const [url, init] = fetchApi.mock.calls[0] ?? [];
    expect(url).toBe(`/api${path}`);
    expect(init?.method ?? 'GET').toBe('GET');
    expect(init?.body).toBeUndefined();
    expect(new Headers(init?.headers).has('content-type')).toBe(false);
  });

  const credentials = { username: 'learner', password: 'example password' };
  const term: UserTerm = { id: 'user/cx/example', kind: 'cx', ar: 'مثال' };
  const note = { text: 'study again', highlight: true };
  const doc = newDoc('هُوَ');
  const entry = { particle: 'في', meaning: 'in' };
  const occurrence = { sentenceId: 's1', nodeId: 'n2' };
  it.each([
    [
      'POST',
      '/auth/login',
      credentials,
      () => api.signIn(credentials.username, credentials.password),
    ],
    [
      'POST',
      '/auth/signup',
      credentials,
      () => api.signUp(credentials.username, credentials.password),
    ],
    ['PUT', '/books/one%2Ftwo/position', { position: 5 }, () => api.savePosition('one/two', 5)],
    ['PUT', '/analyses/s1/notes/n%2F2', note, () => api.saveNote('s1', 'n/2', note)],
    [
      'PUT',
      '/analyses/s1',
      { doc, log: [], ownerId: 'alice' },
      () => api.saveAnalysis('s1', doc, [], 'alice'),
    ],
    ['PUT', '/terms', term, () => api.saveTerm(term)],
    ['POST', '/vocab/particles', { entry }, () => api.createVocab('particles', entry)],
    [
      'PUT',
      '/vocab/particles/e1',
      { entry, occurrence },
      () => api.updateVocab('particles', 'e1', entry, occurrence),
    ],
  ] as const)('%s %s sends JSON', async (method, path, payload, save) => {
    fetchApi.mockResolvedValue(Response.json({ id: 'saved' }));
    await expect(save()).resolves.toEqual({ id: 'saved' });
    const [url, init] = fetchApi.mock.calls[0] ?? [];
    expect(url).toBe(`/api${path}`);
    expect(init?.method).toBe(method);
    expect(new Headers(init?.headers).get('content-type')).toBe('application/json');
    expect(JSON.parse(String(init?.body))).toEqual(payload);
    expect(init?.keepalive).toBe(false);
  });

  it.each([
    ['DELETE', '/terms/cx/example', () => api.deleteTerm(term.id)],
    ['DELETE', '/vocab/verbs/e1', () => api.deleteVocab('verbs', 'e1')],
    ['POST', '/auth/logout', api.signOut],
  ] as const)(
    '%s %s accepts an empty response; only deletes survive navigation',
    async (method, path, send) => {
      fetchApi.mockResolvedValue(new Response(null, { status: 204 }));
      await expect(send()).resolves.toBeUndefined();
      const [url, init] = fetchApi.mock.calls[0] ?? [];
      expect(url).toBe(`/api${path}`);
      expect(init?.method).toBe(method);
      expect(init?.body).toBeUndefined();
      expect(init?.keepalive).toBe(method === 'DELETE');
    },
  );
});

it('reports a 401 even before a listener mounts, then signals session expiry only outside auth', async () => {
  fetchApi.mockImplementation(async () =>
    Response.json({ error: 'unauthorized', message: 'Sign in again' }, { status: 401 }),
  );
  await expect(api.terms()).rejects.toBeInstanceOf(ApiError);
  const expired = vi.fn();
  whenSignedOut(expired);
  await expect(api.signIn('learner', 'wrong')).rejects.toMatchObject({
    status: 401,
    message: 'Sign in again',
  });
  expect(expired).not.toHaveBeenCalled();
  await expect(api.books()).rejects.toMatchObject({ status: 401 });
  expect(expired).toHaveBeenCalledOnce();
});

it('falls back to the error field, then to the HTTP reason for a non-JSON response', async () => {
  fetchApi
    .mockResolvedValueOnce(Response.json({ error: 'Invalid term' }, { status: 400 }))
    .mockResolvedValueOnce(new Response('offline', { status: 502, statusText: 'Bad Gateway' }));
  await expect(api.terms()).rejects.toMatchObject({ status: 400, message: 'Invalid term' });
  await expect(api.books()).rejects.toMatchObject({ status: 502, message: 'Bad Gateway' });
});
