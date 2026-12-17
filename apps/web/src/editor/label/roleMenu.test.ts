import { makeView } from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { examples } from '../../app/examples.ts';
import { roleMenu } from './RoleStep.tsx';

const doc = examples.ex01 as NonNullable<typeof examples.ex01>;
const view = makeView(doc);
const id = 'ex01:n2';
const node = view.doc.nodes[id] as NonNullable<(typeof view.doc.nodes)[string]>;
const parentId = view.parentOf.get(id)?.parent.id;

describe('role menu ranking by use (gap G17)', () => {
  it('moves a role the learner uses often to the front of its family group', () => {
    const plain = roleMenu(view, node, parentId, '');
    const family = plain.find((g) => g.id !== 'here' && g.roles.length > 1);
    expect(family).toBeDefined();
    const last = family?.roles.at(-1)?.role.id as string;
    const ranked = roleMenu(view, node, parentId, '', { [last]: 5 });
    expect(ranked.find((g) => g.id === family?.id)?.roles[0]?.role.id).toBe(last);
  });

  it('keeps registry order when nothing has been used', () => {
    const a = roleMenu(view, node, parentId, '').map((g) => g.roles.map((r) => r.role.id));
    const b = roleMenu(view, node, parentId, '', {}).map((g) => g.roles.map((r) => r.role.id));
    expect(b).toEqual(a);
  });
});

// Latin-keyboard search (docs/latin-search.md): the role menu's search field finds Arabic roles from
// Latin letters, as one ranked list.
describe('role menu search, from a Latin keyboard', () => {
  const top = (q: string, usage: Record<string, number> = {}) =>
    roleMenu(view, node, parentId, q, usage)[0]?.roles.map((r) => r.role.id) ?? [];

  it('is one list of matches, best first: fa3l is فاعل', () => {
    const groups = roleMenu(view, node, parentId, 'fa3l');
    expect(groups).toHaveLength(1);
    expect(groups[0]?.id).toBe('matches');
    expect(top('fa3l')[0]).toBe('role/fail');
    expect(top('mbtda')[0]).toBe('role/mubtada');
    expect(top('khbr')[0]).toBe('role/khabar');
    expect(top('mDaf ilyh')[0]).toBe('role/mudaf_ilayh');
    expect(top('7rf jr')[0]).toBe('role/harf_jarr');
    expect(top('mf3wl bh')[0]).toBe('role/maful_bih');
  });

  it('English, transliteration and Arabic still find what they found', () => {
    expect(top('subject')[0]).toBe('role/fail');
    expect(top('fail')[0]).toBe('role/fail');
    expect(top('فاعل')[0]).toBe('role/fail');
    expect(top('jar')).toContain('role/harf_jarr');
  });

  it('a role the learner uses a lot does not outrank a better match: match first, then fit, then use', () => {
    expect(top('khbr', { 'role/khabar_kana': 99 })[0]).toBe('role/khabar');
    // خبر كان and خبر كاد match alike; كاد does not fit here, and fit outranks use however often
    // it is used
    const order = top('khbr', { 'role/khabar_kada': 99 });
    expect(order.indexOf('role/khabar_kada')).toBeGreaterThan(order.indexOf('role/khabar_kana'));
  });

  it('use breaks a tie between roles that match and fit alike: مفعول فيه and مفعول معه', () => {
    const plain = top('mf3wl');
    const fih = plain.indexOf('role/maful_fih');
    const maah = plain.indexOf('role/maful_maah');
    expect(fih).toBeGreaterThanOrEqual(0);
    expect(maah).toBeGreaterThanOrEqual(0);
    const first = fih < maah ? 'role/maful_maah' : 'role/maful_fih'; // the one that comes second
    const used = top('mf3wl', { [first]: 9 });
    expect(used.indexOf(first)).toBeLessThan(
      used.indexOf(first === 'role/maful_fih' ? 'role/maful_maah' : 'role/maful_fih'),
    );
  });

  it('finds nothing for what is not there, so the menu can say how it read the query', () => {
    expect(roleMenu(view, node, parentId, 'zzqx')).toEqual([]);
  });
});
