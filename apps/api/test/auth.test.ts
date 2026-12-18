import { readFileSync } from 'node:fs';
import { newDoc, parseDoc } from '@tarkeeb/core';
import { analyses, createDb, sentences, sessions, users } from '@tarkeeb/db';
import { eq, isNull } from 'drizzle-orm';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import { json, PASSWORD, sessionCookie, signUp } from './learner.ts';

const PRACTICE = 'ذَهَبْتُ مِنَ البَيْتِ إِلَى المَسْجِدِ';
const ex01 = parseDoc(
  JSON.parse(
    readFileSync(
      new URL('../../../docs/tarkib-spec/examples/ex01.json', import.meta.url).pathname,
      'utf8',
    ),
  ),
);

describe('accounts', () => {
  const { db, client } = createDb();
  const app = createApp(db);
  afterAll(() => client.end());

  const signIn = (username: string, password: string) =>
    app.request('/api/auth/login', json('POST', { username, password }));
  const meWith = async (cookie: string) =>
    (
      (await (await app.request('/api/auth/me', { headers: { cookie } })).json()) as {
        user: { username: string } | null;
      }
    ).user;

  it('signs up with an HttpOnly, SameSite=Lax session cookie, and /me names the learner', async () => {
    const res = await app.request(
      '/api/auth/signup',
      json('POST', { username: 'Amina_test', password: PASSWORD }),
    );
    expect(res.status).toBe(201);
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/^tarkeeb_session=[\w-]{40,};/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(await meWith(sessionCookie(res))).toEqual(
      expect.objectContaining({ username: 'Amina_test' }),
    );
    // Only a hash of the token is stored.
    const token = sessionCookie(res).split('=')[1] as string;
    expect(await db.select().from(sessions).where(eq(sessions.id, token))).toEqual([]);
  });

  it('rejects malformed JSON and distinguishes a non-object sign-up from invalid fields', async () => {
    const path = '/api/auth/signup';
    const malformed = await app.request(path, { ...json('POST', {}), body: '{' });
    expect(malformed.status).toBe(400);
    expect(await malformed.text()).toBe('Malformed JSON in request body');
    const wrongShape = await app.request(path, json('POST', []));
    expect(wrongShape.status).toBe(400);
    expect(await wrongShape.json()).toMatchObject({
      error: 'Invalid account',
      issues: [{ path: '(root)' }],
    });
  });

  it('does not start a session or expose internal details if sign-up returns no account', async () => {
    using transaction = vi.spyOn(db, 'transaction');
    transaction.mockResolvedValueOnce(undefined);
    using log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await app.request(
      '/api/auth/signup',
      json('POST', { username: 'missing_user', password: PASSWORD }),
    );
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Internal server error' });
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(log).toHaveBeenCalledWith(new Error('sign-up returned nothing'));
  });

  it('refuses a taken username (ignoring case) and a weak sign-up', async () => {
    const { user } = await signUp(app);
    const again = await app.request(
      '/api/auth/signup',
      json('POST', { username: user.username.toUpperCase(), password: PASSWORD }),
    );
    expect(again.status).toBe(409);
    expect(((await again.json()) as { error: string }).error).toBe('That username is taken');
    const weak = await app.request(
      '/api/auth/signup',
      json('POST', { username: 'a b', password: 'short' }),
    );
    expect(weak.status).toBe(400);
    expect(
      ((await weak.json()) as { issues: { path: string }[] }).issues.map((i) => i.path),
    ).toEqual(expect.arrayContaining(['username', 'password']));
  });

  it('signs in (username case ignored) only with the right password, the same way for unknown names', async () => {
    const { user } = await signUp(app);
    const wrong = await signIn(user.username, 'not the password');
    const unknown = await signIn('nobody_at_all', PASSWORD);
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
    expect(wrong.headers.get('set-cookie')).toBeNull();

    const ok = await signIn(` ${user.username.toUpperCase()} `, PASSWORD);
    expect(ok.status).toBe(200);
    expect(await meWith(sessionCookie(ok))).toEqual(
      expect.objectContaining({ username: user.username }),
    );
  });

  it('signs out: the session is gone and its cookie no longer works', async () => {
    const me = await signUp(app);
    expect((await me.request('/api/books')).status).toBe(200);
    const out = await me.request('/api/auth/logout', { method: 'POST' });
    expect(out.status).toBe(204);
    expect(out.headers.get('set-cookie')).toMatch(/tarkeeb_session=;/);
    expect(await meWith(me.cookie)).toBeNull();
    expect((await me.request('/api/books')).status).toBe(401);
  });

  it('still clears the cookie when signing out without a session', async () => {
    const res = await app.request('/api/auth/logout', { method: 'POST' });
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toMatch(/tarkeeb_session=;/);
  });

  it('ends an expired session and renews one that is used near its end', async () => {
    const me = await signUp(app);
    const [row] = await db.select().from(sessions).where(eq(sessions.userId, me.user.id));
    const id = row?.id as string;

    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() + 24 * 3600_000) })
      .where(eq(sessions.id, id));
    const renewed = await me.request('/api/auth/me');
    expect(renewed.headers.get('set-cookie')).toMatch(/^tarkeeb_session=/);
    const [after] = await db.select().from(sessions).where(eq(sessions.id, id));
    expect(after?.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 3600_000);

    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.id, id));
    expect(await meWith(me.cookie)).toBeNull();
    expect(await db.select().from(sessions).where(eq(sessions.id, id))).toEqual([]);
  });

  it('answers 401 on every route but health and auth when signed out', async () => {
    const id = '00000000-0000-4000-8000-000000000000';
    for (const [method, path] of [
      ['GET', '/api/books'],
      ['GET', '/api/books/practice-sentences/sentences/1'],
      ['GET', '/api/analyses/role-usage'],
      ['GET', `/api/analyses/${id}`],
      ['PUT', `/api/analyses/${id}`],
      ['PUT', `/api/analyses/${id}/notes/n1`],
      ['GET', '/api/vocab/counts'],
      ['GET', '/api/vocab/isms'],
      ['POST', '/api/vocab/isms'],
      ['DELETE', `/api/vocab/isms/${id}`],
      ['GET', '/api/terms'],
      ['PUT', '/api/terms'],
      ['DELETE', '/api/terms/role/x'],
    ] as const) {
      const res = await app.request(path, json(method, method === 'GET' ? undefined : {}));
      expect(res.status, `${method} ${path}`).toBe(401);
    }
    expect((await app.request('/api/health')).status).toBe(200);
    expect(await meWith('tarkeeb_session=forged')).toBeNull();
  });

  it("keeps each learner's analyses, notes, vocab and terms to themselves", async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const s = (
      (await (await a.request('/api/books/practice-sentences/sentences/1')).json()) as {
        sentence: { id: string; text: string };
      }
    ).sentence;
    await db.delete(analyses).where(eq(analyses.sentenceId, s.id));
    const doc = newDoc(s.text);
    const leaf = Object.values(doc.nodes).find((n) => n.kind === 'leaf')?.id as string;

    expect((await a.request(`/api/analyses/${s.id}`, json('PUT', doc))).status).toBe(200);
    await a.request(
      `/api/analyses/${s.id}/notes/${leaf}`,
      json('PUT', { text: 'mine', highlight: true }),
    );
    const entry = await a.request(
      '/api/vocab/particles',
      json('POST', {
        entry: { particle: 'مِنْ', meaning: 'from' },
        occurrence: { sentenceId: s.id, nodeId: leaf },
      }),
    );
    const { id: entryId } = (await entry.json()) as { id: string };
    const term = {
      id: 'user/role/apitest_private',
      kind: 'role',
      ar: 'خاص',
      family: 'fam/umda',
      case: 'rafa',
    };
    expect((await a.request('/api/terms', json('PUT', term))).status).toBe(200);

    // A delayed autosave from A must not write to B after the browser changes accounts.
    const stale = await b.request(
      `/api/analyses/${s.id}`,
      json('PUT', { doc, log: [], ownerId: a.user.id }),
    );
    expect(stale.status).toBe(409);
    // B sees none of it…
    const seen = (await (await b.request(`/api/analyses/${s.id}`)).json()) as {
      doc: unknown;
      notes: unknown;
      vocab: unknown;
    };
    expect(seen).toEqual(expect.objectContaining({ doc: null, notes: {}, vocab: {} }));
    expect(await (await b.request('/api/vocab/particles')).json()).toEqual([]);
    expect(await (await b.request('/api/vocab/counts')).json()).toEqual({
      isms: 0,
      verbs: 0,
      particles: 0,
    });
    expect(await (await b.request('/api/terms')).json()).toEqual([]);
    // …and can't read, change or delete A's entry by its id.
    expect((await b.request(`/api/vocab/particles/${entryId}`)).status).toBe(404);
    const edit = { entry: { particle: 'مِنْ', meaning: 'changed' } };
    expect((await b.request(`/api/vocab/particles/${entryId}`, json('PUT', edit))).status).toBe(
      404,
    );
    await b.request(`/api/vocab/particles/${entryId}`, { method: 'DELETE' });
    await b.request('/api/terms/role/apitest_private', { method: 'DELETE' });

    // B may use the same term id and save the same sentence without touching A's.
    expect((await b.request('/api/terms', json('PUT', { ...term, ar: 'لي' }))).status).toBe(200);
    expect(
      (await b.request(`/api/analyses/${s.id}`, json('PUT', { doc, log: [], ownerId: b.user.id })))
        .status,
    ).toBe(200);
    expect(
      (
        (await (await a.request(`/api/vocab/particles/${entryId}`)).json()) as {
          entry: { meaning: string };
        }
      ).entry.meaning,
    ).toBe('from');
    const aTerms = (await (await a.request('/api/terms')).json()) as { ar: string }[];
    expect(aTerms.map((t) => t.ar)).toEqual(['خاص']);
    const aView = (await (await a.request(`/api/analyses/${s.id}`)).json()) as {
      notes: unknown;
      vocab: unknown;
    };
    expect(aView.notes).toEqual({ [leaf]: { text: 'mine', highlight: true } });
    expect(aView.vocab).toEqual({ [leaf]: { bank: 'harf', entryId } });
    await db.delete(analyses).where(eq(analyses.sentenceId, s.id));
  });

  it('opens a starting analysis for everyone; the first edit saves a private copy', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const s = (
      (await (await a.request('/api/books/spec-examples/sentences/1')).json()) as {
        sentence: { id: string; text: string };
      }
    ).sentence;
    const before = (await (await a.request(`/api/analyses/${s.id}`)).json()) as {
      doc: unknown;
      status: string;
      updatedAt: unknown;
    };
    expect(before).toEqual(
      expect.objectContaining({ doc: ex01, status: 'complete', updatedAt: null }),
    );

    const blank = newDoc(s.text);
    expect((await a.request(`/api/analyses/${s.id}`, json('PUT', blank))).status).toBe(200);
    expect(
      ((await (await a.request(`/api/analyses/${s.id}`)).json()) as { doc: unknown }).doc,
    ).toEqual(blank);
    expect(
      ((await (await b.request(`/api/analyses/${s.id}`)).json()) as { doc: unknown }).doc,
    ).toEqual(ex01);
  });

  it('gives the work saved before accounts to the first account created', async () => {
    // The placeholder migration 0006 makes on a database that already had work.
    await db.delete(users).where(isNull(users.username));
    const [placeholder] = await db.insert(users).values({}).returning();
    const [s] = await db.select().from(sentences).where(eq(sentences.text, PRACTICE));
    await db.delete(analyses).where(eq(analyses.sentenceId, s?.id as string));
    const doc = newDoc(PRACTICE);
    await db.insert(analyses).values({
      userId: placeholder?.id as string,
      sentenceId: s?.id as string,
      graph: doc,
      schemaVersion: 2,
      registryVersion: doc.registry.version,
    });

    const first = await signUp(app);
    expect(first.user.id).toBe(placeholder?.id);
    expect(
      ((await (await first.request(`/api/analyses/${s?.id}`)).json()) as { doc: unknown }).doc,
    ).toEqual(doc);
    const second = await signUp(app);
    expect(second.user.id).not.toBe(placeholder?.id);
    expect(
      ((await (await second.request(`/api/analyses/${s?.id}`)).json()) as { doc: unknown }).doc,
    ).toBeNull();
    await db.delete(analyses).where(eq(analyses.sentenceId, s?.id as string));
  });
});
