import { createDb, userTerms } from '@tarkeeb/db';
import { like } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { signUp } from './learner.ts';

// Custom terms (spec §12 user overlays), on the test database.
describe('/api/terms', () => {
  const { db, client } = createDb();
  const app = createApp(db);
  let me: Awaited<ReturnType<typeof signUp>>;
  beforeAll(async () => {
    me = await signUp(app);
  });
  afterAll(() => client.end());
  beforeEach(() => db.delete(userTerms).where(like(userTerms.id, 'user/%/apitest%')));
  const put = (body: unknown) =>
    me.request('/api/terms', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  it('creates, lists, updates and deletes a custom role', async () => {
    const role = {
      id: 'user/role/apitest_muqsam',
      kind: 'role',
      ar: 'مقسم به',
      family: 'fam/umda',
      case: 'jarr',
      parents: ['cx/jar_majrur'],
    };
    expect((await put(role)).status).toBe(200);
    expect((await put({ ...role, ar: 'المقسم به' })).status).toBe(200);
    const list = (await (await me.request('/api/terms')).json()) as { id: string; ar: string }[];
    expect(list.find((t) => t.id === role.id)?.ar).toBe('المقسم به');
    expect((await me.request('/api/terms/role/apitest_muqsam', { method: 'DELETE' })).status).toBe(
      204,
    );
    expect((await me.request('/api/terms/role/apitest_muqsam', { method: 'DELETE' })).status).toBe(
      404,
    );
  });

  it('keeps only the applicable relationships for custom classes and constructions', async () => {
    const term = { id: 'user/class/apitest_name', kind: 'class', ar: 'اسم', parent: 'class/ism' };
    const roleFields = { family: 'fam/umda', case: 'rafa', parents: ['cx/jar_majrur'] };
    const saved = await put({ ...term, ...roleFields });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({
      ...term,
      en: null,
      family: null,
      case: null,
      parents: [],
    });
    const cx = { id: 'user/cx/apitest_group', kind: 'cx', ar: 'تركيب', en: 'group' };
    const group = await put({ ...cx, parent: term.id });
    expect(await group.json()).toEqual({
      ...cx,
      parent: null,
      family: null,
      case: null,
      parents: [],
    });
  });

  it('requires a class parent and both role fields before saving', async () => {
    const term = { id: 'user/class/apitest_name', kind: 'class', ar: 'اسم' };
    expect((await put(term)).status).toBe(400);
    const role = { id: 'user/role/apitest_role', kind: 'role', ar: 'خاص' };
    expect((await put({ ...role, family: 'fam/umda' })).status).toBe(400);
    expect((await put({ ...role, case: 'rafa' })).status).toBe(400);
  });

  it('refuses ids outside user/, mismatched kinds and roles without a family', async () => {
    expect((await put({ id: 'role/fail', kind: 'role', ar: 'x' })).status).toBe(400);
    expect((await put({ id: 'user/cx/apitest_a', kind: 'role', ar: 'x' })).status).toBe(400);
    expect((await put({ id: 'user/role/apitest_b', kind: 'role', ar: 'x' })).status).toBe(400);
    expect(
      (await put({ id: 'user/class/apitest_c', kind: 'class', ar: 'x', parent: 'class/nope' }))
        .status,
    ).toBe(400);
  });
});
