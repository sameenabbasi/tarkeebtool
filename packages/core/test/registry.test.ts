import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cmRoles, contentModel } from '../src/advise/contentModel.ts';
import { templateSlots } from '../src/project/fill.ts';
import { IRAB_PROJECTION, IRAB_TEMPLATES } from '../src/project/irab.ts';
import { NARRATIVE_PROJECTION, NARRATIVE_TEMPLATES } from '../src/project/narrative.ts';
import { SARF_PROJECTION, SARF_TEMPLATES } from '../src/project/sarf.ts';
import type { Value } from '../src/registry/index.ts';
import {
  abstractGovernorOf,
  attributeOf,
  babOf,
  categoryOf,
  classOf,
  declOf,
  facetOf,
  findValue,
  labelOf,
  lexgroupOf,
  particleOf,
  projectionOf,
  proseLabel,
  registry,
  relationTypeOf,
  searchTerms,
  slugOf,
  termKinds,
} from '../src/registry/index.ts';
import { stripMarks } from '../src/text/arabic.ts';

/** The registry cross-reference checks of tools/validate.py (spec §12.3 step 2). */
describe('grammar registry', () => {
  it('registry.json is up to date with docs/tarkib-spec/registry/*.yaml', () => {
    const script = join(import.meta.dirname, '../scripts/build-registry.ts');
    expect(() =>
      execFileSync(process.execPath, [script, '--check'], { stdio: 'pipe' }),
    ).not.toThrow();
  });

  it('distinguishes an abstract governor from missing selections and unknown terms', () => {
    expect(abstractGovernorOf('abstract/ibtida')?.ar).toBe('الابتداء');
    expect(abstractGovernorOf('abstract/unknown')).toBeUndefined();
    expect(relationTypeOf(null)).toBeUndefined();
    expect(declOf(undefined)).toBeUndefined();
    expect(lexgroupOf(null)).toBeUndefined();
    expect(labelOf(undefined)).toBe('');
  });

  it('has the spec v0.4 counts', () => {
    expect(
      [
        registry.roles,
        registry.constructions,
        registry.presets,
        registry.classes,
        registry.relations,
        registry.attributes,
        registry.facets,
        registry.qualifiers,
        registry.predicates,
      ].map((x) => x.length),
    ).toEqual([113, 39, 8, 81, 13, 39, 7, 43, 20]);
    expect(
      [registry.declensions, registry.abwab, registry.lexgroups, registry.attributeGroups].map(
        (x) => x.length,
      ),
    ).toEqual([13, 15, 10, 3]);
  });

  it('the ṣarf layer’s fields name things the registry has (attributes.yaml, registry 0.3)', () => {
    const groups = new Set(registry.attributeGroups.map((g) => g.id));
    const isClass = (id: string) => termKinds.get(id) === 'class';
    const isPred = (id: string) => registry.predicates.some((p) => p.id === id);
    const walk = (vs: Value[] | undefined, f: (v: Value) => void) => {
      for (const v of vs ?? []) {
        f(v);
        walk(v.children, f);
      }
    };
    for (const a of registry.attributes) {
      if (a.group !== undefined) expect(groups.has(a.group), `${a.id} group`).toBe(true);
      for (const c of a.applies_to ?? []) expect(isClass(c), `${a.id} applies_to ${c}`).toBe(true);
      for (const c of a.pass?.for ?? []) expect(isClass(c), `${a.id} pass ${c}`).toBe(true);
      if (a.values_from) expect(['bab', 'lexgroup'], a.id).toContain(a.values_from);
      const rb = a.replacedBy;
      for (const r of Array.isArray(rb) ? rb : rb ? [rb] : [])
        expect(['attribute', 'class'], `${a.id} replacedBy ${r}`).toContain(termKinds.get(r));
      for (const d of a.derived_from ?? [])
        expect(termKinds.get(d), `${a.id} derived_from`).toBe('attribute');
      if (a.when) {
        expect(isPred(a.when.pred), `${a.id} when`).toBe(true);
        if (a.when.attr) expect(termKinds.get(String(a.when.attr)), a.id).toBe('attribute');
      }
      walk(a.values, (v) => {
        for (const c of v.applies_to ?? []) expect(isClass(c), `${a.id}:${v.id} ${c}`).toBe(true);
        for (const alt of v.alt ?? [])
          if (alt.school) expect(termKinds.get(alt.school), `${a.id}:${v.id}`).toBe('school');
      });
    }
    // Every transitivity says how many مفعول به it takes (the object-count advisory).
    for (const v of attributeOf('attr/transitivity')?.values ?? [])
      expect(Number.isInteger(v.objects) && (v.objects as number) >= 0, v.id).toBe(true);
    // Every number names its word-form number (narrative, ṣīgha cells).
    for (const v of attributeOf('attr/number')?.values ?? [])
      expect(['mufrad', 'muthanna', 'plural'], `attr/number:${v.id}`).toContain(v.sigha);
    // The fourteen cells, each a real person, gender and number.
    const cells = attributeOf('attr/sigha')?.cells ?? [];
    expect(cells.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    const has = (attr: string, id: string | undefined) =>
      id === undefined || !!findValue(attributeOf(attr)?.values, id);
    for (const c of cells) {
      expect(has('attr/person', c.person), `cell ${c.n}`).toBe(true);
      expect(has('attr/gender', c.gender), `cell ${c.n}`).toBe(true);
      expect(has('attr/number', c.number), `cell ${c.n}`).toBe(true);
    }
    // A class's kind of noun is a value of attr/derivation.
    for (const c of registry.classes)
      if (c.derivation) expect(has('attr/derivation', c.derivation), c.id).toBe(true);
    expect(termKinds.get('school/arab1')).toBe('school');
  });

  it('every declension class names real signs, states, classes and facts', () => {
    const sign = (id: string) => !!findValue(attributeOf('attr/irab_sign')?.values, id);
    const state = (id: string) => !!findValue(attributeOf('attr/inflection_state')?.values, id);
    for (const [k, v] of Object.entries(registry.declensionOriginal))
      expect(state(k) && sign(v as string), `original ${k}`).toBe(true);
    for (const d of registry.declensions) {
      if (d.like) expect(declOf(d.like), `${d.id} like`).toBeDefined();
      else expect(d.signs, `${d.id} signs`).toBeDefined();
      for (const [k, v] of Object.entries(d.signs ?? {}))
        expect(state(k) && sign(v as string), `${d.id} ${k}`).toBe(true);
      for (const [k, vs] of Object.entries(d.also ?? {}))
        for (const v of vs ?? []) expect(state(k) && sign(v), `${d.id} also ${k}`).toBe(true);
      const refs = JSON.stringify(d.when ?? {}).match(/(pred|attr|class|lex)\/[a-z0-9_]+/g) ?? [];
      for (const r of refs)
        expect(
          termKinds.has(r) || registry.predicates.some((p) => p.id === r),
          `${d.id} when ${r}`,
        ).toBe(true);
      for (const n of d.cells ?? []) expect(n >= 1 && n <= 14, `${d.id} cell ${n}`).toBe(true);
    }
    const value = (attr: string) => (id: string) => !!findValue(attributeOf(attr)?.values, id);
    for (const e of registry.estimates) {
      if (e.ending) expect(value('attr/ending')(e.ending), e.ending).toBe(true);
      expect(value('attr/taqdir_reason')(e.reason), e.reason).toBe(true);
      for (const p of e.places) expect(value('attr/sign_place')(p), p).toBe(true);
      for (const st of e.muqaddar) expect(state(st), st).toBe(true);
    }
  });

  it('every verb form has the course’s parts, and every table a base the forms have', () => {
    const orders = registry.abwab.map((b) => b.order);
    expect(new Set(orders).size).toBe(orders.length);
    for (const b of registry.abwab) {
      expect(b.past && b.present, b.id).toBeTruthy();
      expect(b.kind === 'mujarrad' ? !!b.letter && !!b.symbol : !!b.numeral, b.id).toBe(true);
      for (const alt of b.alt ?? [])
        if (alt.school) expect(termKinds.get(alt.school), b.id).toBe('school');
    }
    for (const p of registry.paradigms) {
      expect(
        registry.abwab.some((b) => !!b[p.base]),
        `${p.id} base ${p.base}`,
      ).toBe(true);
      const ns = p.cells.map((c) => c.n);
      expect(new Set(ns).size, p.id).toBe(ns.length);
      for (const n of ns) expect(n >= 1 && n <= 14, `${p.id} cell ${n}`).toBe(true);
      for (const b of p.verify_for ?? []) expect(babOf(b), `${p.id} ${b}`).toBeDefined();
    }
    expect(classOf('class/fiil_mudari')?.en).not.toMatch(/imperfect/);
  });

  it('every content model parses, uses known roles, and has its head as a slot', () => {
    for (const cx of registry.constructions) {
      const cm = contentModel(cx.content);
      expect(cm, cx.id).not.toBeNull();
      const slots = cmRoles(cm as never);
      for (const s of slots) expect(termKinds.get(`role/${s}`), `${cx.id} → ${s}`).toBe('role');
      if (cx.head) expect(slots.has(slugOf(cx.head)), `${cx.id} head`).toBe(true);
    }
  });

  it('every clause function is a facet value, and every facet value has a role that yields it', () => {
    const values = new Set(
      registry.facets.find((f) => f.id === 'facet/clause_function')?.values?.map((v) => v.id),
    );
    const yielded = new Set<string>();
    for (const r of registry.roles) {
      const cf = r.clause_function;
      if (!cf) continue;
      const own =
        typeof cf === 'object'
          ? (Object.values(cf.by_position) as string[])
          : cf === 'follows'
            ? ['tabia_li_mufrad', 'tabia_li_jumla_dhat_mahall', 'tabia_li_ma_la_mahall']
            : [cf];
      for (const v of own) {
        expect(values.has(v), `${r.id} → ${v}`).toBe(true);
        yielded.add(v);
      }
    }
    expect([...values].filter((v) => !yielded.has(v))).toEqual([]);
  });

  it('every slot of a content model is offered by its role (parents)', () => {
    for (const cx of registry.constructions) {
      for (const s of cmRoles(contentModel(cx.content) as never)) {
        const parents = registry.roles.find((r) => r.id === `role/${s}`)?.parents ?? [];
        const ok =
          parents.includes(cx.id) ||
          parents.includes('any') ||
          (cx.kind === 'clause' && parents.includes('any_clause'));
        expect(ok, `${cx.id} offers ${s}`).toBe(true);
      }
    }
  });

  it('every role parent, accepted construction and class resolves', () => {
    for (const r of registry.roles) {
      for (const p of r.parents)
        if (p !== 'any' && p !== 'any_clause')
          expect(termKinds.get(p), `${r.id} parent ${p}`).toBe('construction');
      for (const a of r.accepts ?? []) {
        if (a.cx) expect(termKinds.get(a.cx), a.cx).toBe('construction');
        for (const c of [a.class ?? []].flat()) expect(termKinds.get(c), c).toBe('class');
      }
    }
  });
});

describe('custom terms (spec §12 user overlays)', async () => {
  const { applyOverlay, roleOf, constructionOf, classOf, classAncestry, registry, termLabel } =
    await import('../src/registry/index.ts');
  const { rolesOfferedBy } = await import('../src/advise/compat.ts');
  const before = registry.roles.length;

  it('offers minimal overlays with default role metadata and searchable glosses', ({
    onTestFinished,
  }) => {
    onTestFinished(() => applyOverlay([]));
    applyOverlay([
      { id: 'user/role/mawdu', kind: 'role', ar: 'موضوع', en: 'topic' },
      { id: 'user/class/custom', kind: 'class', ar: 'خاص' },
    ]);
    const topic = roleOf('user/role/mawdu');
    expect(topic).toMatchObject({ family: 'fam/umda', case: 'none', parents: [] });
    expect(searchTerms(registry.roles, 'topic')).toContain(topic);
    expect(classAncestry('user/class/custom')).toEqual(['user/class/custom']);
    expect(termLabel('role/not_in_registry')).toBe('role/not_in_registry');
  });

  it('merges roles, constructions and classes, and replaces them on the next call', () => {
    applyOverlay([
      { id: 'user/cx/qasam', kind: 'cx', ar: 'جملة القسم' },
      {
        id: 'user/role/muqsam_bihi',
        kind: 'role',
        ar: 'مقسم به',
        family: 'fam/umda',
        case: 'jarr',
        parents: ['user/cx/qasam'],
      },
      { id: 'user/class/harf_qasam', kind: 'class', ar: 'حرف قسم', parent: 'class/harf' },
      { id: 'role/fail', kind: 'role', ar: 'clash' } as never,
    ]);
    expect(roleOf('user/role/muqsam_bihi')?.case).toBe('jarr');
    expect(termLabel('user/cx/qasam')).toBe('جملة القسم');
    expect(rolesOfferedBy('user/cx/qasam').map((r) => r.id)).toEqual(['user/role/muqsam_bihi']);
    expect(classAncestry('user/class/harf_qasam').at(-1)).toBe('class/harf');
    expect(roleOf('role/fail')?.ar).toBe('فاعل');
    expect(registry.roles.length).toBe(before + 1);

    applyOverlay([]);
    expect(roleOf('user/role/muqsam_bihi')).toBeUndefined();
    expect(constructionOf('user/cx/qasam')).toBeUndefined();
    expect(classOf('user/class/harf_qasam')).toBeUndefined();
    expect(registry.roles.length).toBe(before);
  });

  it('each projection has every template its renderer fills, with only the slots it supplies', () => {
    for (const [id, needs] of [
      [IRAB_PROJECTION, IRAB_TEMPLATES],
      [NARRATIVE_PROJECTION, NARRATIVE_TEMPLATES],
      [SARF_PROJECTION, SARF_TEMPLATES],
    ] as const) {
      const templates = projectionOf(id)?.templates ?? {};
      expect(Object.keys(templates).sort(), id).toEqual(Object.keys(needs).sort());
      for (const [key, slots] of Object.entries(needs))
        for (const slot of templateSlots(templates[key] as string))
          expect(slots, `${id} ${key} {${slot}}`).toContain(slot);
    }
  });

  it('each projection’s word tables and term overrides name things the registry has', () => {
    const values = (attr: string) => (id: string) => !!findValue(attributeOf(attr)?.values, id);
    const irabWords = projectionOf(IRAB_PROJECTION)?.words ?? {};
    for (const id of Object.keys(irabWords.state ?? {}))
      expect(values('attr/position')(id), id).toBe(true);
    for (const id of Object.keys(irabWords.state_noun ?? {}))
      expect(values('attr/position')(id), id).toBe(true);
    for (const [sign, kinds] of Object.entries(irabWords.sign_kind ?? {})) {
      expect(values('attr/irab_sign')(sign), sign).toBe(true);
      for (const kind of Object.keys(kinds))
        expect(values('attr/inflection_kind')(kind), kind).toBe(true);
    }
    for (const id of [...Object.keys(irabWords.lead ?? {}), ...Object.keys(irabWords.dual ?? {})])
      expect(id === 'other' || !!categoryOf(id) || termKinds.has(id), id).toBe(true);
    for (const id of Object.keys(irabWords.deleted ?? {}))
      expect(values('attr/sign_place')(id), id).toBe(true);
    for (const [decl, attr] of Object.entries(irabWords.cause ?? {})) {
      expect(declOf(decl), decl).toBeDefined();
      expect(attributeOf(attr as string), `${decl} → ${attr}`).toBeDefined();
    }
    for (const id of Object.keys(projectionOf(SARF_PROJECTION)?.words?.kind ?? {}))
      expect(classOf(id), id).toBeDefined();
    // «لأنه …» is a choice per class: each says how the books word it, or that they do not.
    const irabTerms = projectionOf(IRAB_PROJECTION)?.terms ?? {};
    for (const d of registry.declensions) expect(irabTerms[d.id], d.id).toHaveProperty('ar');
    for (const p of registry.projections)
      for (const id of Object.keys(p.terms ?? {})) {
        const [term, value] = id.split(':');
        expect(termKinds.has(term as string), `${p.id} ${id}`).toBe(true);
        if (value)
          expect(
            !!findValue((facetOf(term as string) ?? attributeOf(term as string))?.values, value),
            `${p.id} ${id}`,
          ).toBe(true);
      }
  });

  it('the narrative glosses every core role, and each `of` names a sibling role', () => {
    const terms = projectionOf(NARRATIVE_PROJECTION)?.terms ?? {};
    for (const r of registry.roles) {
      if ((r as { status?: string }).status === 'core') {
        const own = terms[r.id];
        expect(own?.en || (own && 'ar' in own && own.ar === null), r.id).toBeTruthy();
      }
      for (const other of r.of ?? []) {
        const sibling = registry.roles.find((x) => x.id === other);
        expect(sibling, `${r.id} of ${other}`).toBeDefined();
        expect(
          r.parents.some((p) => sibling?.parents.includes(p)),
          `${r.id} of ${other}: no shared construction`,
        ).toBe(true);
      }
    }
  });

  it('each listed particle is unvowelled, has a known class and role, and is unique under them', () => {
    const seen = new Set<string>();
    for (const p of registry.particles) {
      expect(stripMarks(p.form), p.form).toBe(p.form);
      expect(stripMarks(p.cite), p.cite).toBe(p.form);
      expect(p.class || p.role, p.form).toBeTruthy();
      if (p.class) expect(termKinds.get(p.class), `${p.form} ${p.class}`).toBe('class');
      if (p.role) expect(termKinds.get(p.role), `${p.form} ${p.role}`).toBe('role');
      for (const key of [p.class, p.role]) {
        if (!key) continue;
        expect(seen.has(`${p.form}|${key}`), `${p.form} ${key}`).toBe(false);
        seen.add(`${p.form}|${key}`);
      }
      // It words the learner's choice: no match without the class or the role.
      expect(particleOf(p.form, undefined, undefined), p.form).toBeUndefined();
      expect(particleOf(p.form, p.class, undefined) ?? particleOf(p.form, undefined, p.role)).toBe(
        p,
      );
    }
  });

  it('every label can be said in running text: no bracket or second name survives', () => {
    for (const t of [
      ...registry.roles,
      ...registry.constructions,
      ...registry.classes,
      ...registry.qualifiers,
      ...registry.relations,
    ])
      for (const label of [t.ar, ...(t.alt ?? []).map((a) => a.ar)])
        for (const name of label.split(' / ')) {
          const said = proseLabel(name);
          expect(said, t.id).not.toBe('');
          expect(said, t.id).not.toMatch(/[()]| \/ /);
        }
  });
});
