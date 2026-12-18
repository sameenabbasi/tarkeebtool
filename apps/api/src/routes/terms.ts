import { zValidator } from '@hono/zod-validator';
import { registry, USER_TERM_ID, type UserTerm } from '@tarkeeb/core';
import { type Database, userTerms } from '@tarkeeb/db';
import { and, asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AuthEnv, requireUser } from '../auth/session.ts';
import { readableError } from '../validation.ts';

const CASES = ['rafa', 'nasb', 'jarr', 'jazm', 'none', 'follows', 'by_construction'] as const;
const families = new Set(registry.families.map((f) => f.id));
const isCx = (id: string) =>
  /^user\/cx\/[a-z0-9_]+$/.test(id) || registry.constructions.some((c) => c.id === id);
const isClass = (id: string) =>
  /^user\/class\/[a-z0-9_]+$/.test(id) || registry.classes.some((c) => c.id === id);

/** A custom term as the "My terms" form sends it (spec §12 user overlays). */
const Term = z
  .object({
    id: z.string().regex(USER_TERM_ID, 'must be user/role|cx|class/<lower_case_slug>'),
    kind: z.enum(['role', 'cx', 'class']),
    ar: z.string().trim().min(1, 'needs an Arabic name'),
    en: z.string().trim().optional().nullable(),
    family: z
      .string()
      .refine((f) => families.has(f), 'not a registry family')
      .optional()
      .nullable(),
    case: z.enum(CASES).optional().nullable(),
    parents: z.array(z.string().refine(isCx, 'not a construction')).default([]),
    parent: z.string().refine(isClass, 'not a word class').optional().nullable(),
  })
  .refine((t) => t.id.split('/')[1] === t.kind, { message: 'id and kind disagree', path: ['id'] })
  .refine((t) => t.kind !== 'role' || (t.family && t.case), {
    message: 'a role needs a family and a case',
    path: ['family'],
  })
  .refine((t) => t.kind !== 'class' || t.parent, {
    message: 'a class needs a parent class',
    path: ['parent'],
  });

const Param = z.object({
  kind: z.enum(['role', 'cx', 'class']),
  slug: z.string().regex(/^[a-z0-9_]+$/),
});

const toTerm = (r: typeof userTerms.$inferSelect): UserTerm => ({
  id: r.id,
  kind: r.kind,
  ar: r.ar,
  en: r.en,
  family: r.family,
  case: r.case as UserTerm['case'],
  parents: r.parents,
  parent: r.parent,
});

export function termRoutes(db: Database) {
  return new Hono<AuthEnv>()
    .use(requireUser(db))
    .get('/', async (c) => {
      const rows = await db
        .select()
        .from(userTerms)
        .where(eq(userTerms.userId, c.get('user').id))
        .orderBy(asc(userTerms.kind), asc(userTerms.ar));
      return c.json(rows.map(toTerm));
    })
    .put('/', zValidator('json', Term, readableError('term')), async (c) => {
      const t = c.req.valid('json');
      const row = {
        kind: t.kind,
        ar: t.ar,
        en: t.en || null,
        family: t.kind === 'role' ? t.family : null,
        case: t.kind === 'role' ? t.case : null,
        parents: t.kind === 'role' ? t.parents : [],
        parent: t.kind === 'class' ? t.parent : null,
      };
      const [saved] = await db
        .insert(userTerms)
        .values({ userId: c.get('user').id, id: t.id, ...row })
        .onConflictDoUpdate({ target: [userTerms.userId, userTerms.id], set: row })
        .returning();
      return c.json(toTerm(saved as typeof userTerms.$inferSelect));
    })
    .delete('/:kind/:slug', zValidator('param', Param, readableError('term id')), async (c) => {
      const { kind, slug } = c.req.valid('param');
      const gone = await db
        .delete(userTerms)
        .where(
          and(eq(userTerms.userId, c.get('user').id), eq(userTerms.id, `user/${kind}/${slug}`)),
        )
        .returning({ id: userTerms.id });
      return gone.length ? c.body(null, 204) : c.json({ error: 'Not found' }, 404);
    });
}
