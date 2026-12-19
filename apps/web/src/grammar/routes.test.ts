import type { GraphView } from '@tarkeeb/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  allOpen,
  asMapOpen,
  flip,
  loadOpen,
  loadViewport,
  noneOpen,
  saveOpen,
  saveViewport,
} from './mapState.ts';
import { focusPath, isFocusPath, viewFromPath, viewKey, viewPath } from './routes.ts';
import { askedOf, backToLabel, originLabel, trailOf, withTrail } from './search.ts';

describe('addresses', () => {
  it.each<GraphView>([
    { kind: 'map' },
    { kind: 'overview' },
    { kind: 'sarf' },
    { kind: 'construction', id: 'cx/jumla_ismiyya' },
    { kind: 'focus', id: 'role/majrur' },
    { kind: 'focus', id: 'cat/jumla' },
    { kind: 'focus', id: 'cx/jar_majrur' },
    { kind: 'focus', id: 'class/damir_muttasil' },
  ])('%o round-trips', (v) => {
    expect(viewFromPath(viewPath(v).replace(/^\/grammar\/?/, ''))).toEqual(v);
  });

  it('an absent router splat means the map, not a focus view', () => {
    expect(viewFromPath(undefined)).toEqual({ kind: 'map' });
    expect(isFocusPath(undefined)).toBe(false);
  });

  it('a focus view lives at /grammar/focus/<term id>, its question in ?can=', () => {
    expect(viewPath({ kind: 'focus', id: 'role/majrur' })).toBe('/grammar/focus/role/majrur');
    expect(focusPath('role/maful_bih', 'cat/jumla')).toBe(
      '/grammar/focus/role/maful_bih?can=cat/jumla',
    );
    expect(focusPath('role/majrur', null)).toBe('/grammar/focus/role/majrur');
    expect(askedOf('?can=cat/jumla', 'role/maful_bih')).toBe('cat/jumla');
  });

  it.each<[GraphView, string, string]>([
    [{ kind: 'map' }, 'Map', 'Back to the map'],
    [{ kind: 'overview' }, 'Overview', 'Back to the overview'],
    [
      { kind: 'construction', id: 'cx/jumla_ismiyya' },
      'nominal sentence',
      'Back to nominal sentence',
    ],
    [{ kind: 'construction', id: 'user/cx/gone' }, 'user/cx/gone', 'Back to its diagram'],
  ])('labels a walk from %o', (origin, crumb, back) => {
    expect(originLabel(origin)).toBe(crumb);
    expect(backToLabel(origin)).toBe(back);
  });

  it('word forms live at /grammar/sarf, a walk from there comes back to it', () => {
    expect(viewPath({ kind: 'sarf' })).toBe('/grammar/sarf');
    const state = withTrail(null, { origin: { kind: 'sarf' }, trail: [] });
    expect(trailOf(state).origin).toEqual({ kind: 'sarf' });
    expect(originLabel({ kind: 'sarf' })).toBe('Sarf');
    expect(backToLabel({ kind: 'sarf' })).toBe('Back to Sarf');
  });

  it('an unknown construction or term is no view', () => {
    expect(viewFromPath('cx/no_such_thing')).toBeNull();
    expect(viewFromPath('focus/role/no_such_thing')).toBeNull();
    expect(viewFromPath('focus/')).toBeNull();
    expect(isFocusPath('focus/role/no_such_thing')).toBe(true);
    expect(isFocusPath('cx/no_such_thing')).toBe(false);
  });

  it('a question the centre can’t be asked is dropped', () => {
    expect(askedOf('?can=role/fail', 'role/majrur')).toBeNull(); // two roles
    expect(askedOf('?can=cat/jumla', 'cx/jumla_ismiyya')).toBeNull(); // two fillers
    expect(askedOf('?can=cat/nothing', 'role/majrur')).toBeNull();
    expect(askedOf('?can=role/majrur', 'role/majrur')).toBeNull();
    expect(askedOf('', 'role/majrur')).toBeNull();
  });

  it('each view has its own key: a focus view never shares a construction’s cache', () => {
    const keys = [
      viewKey({ kind: 'map' }),
      viewKey({ kind: 'overview' }),
      viewKey({ kind: 'sarf' }),
      viewKey({ kind: 'construction', id: 'cx/jar_majrur' }),
      viewKey({ kind: 'focus', id: 'cx/jar_majrur' }),
      viewKey({ kind: 'focus', id: 'role/majrur' }),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('what the map keeps open', () => {
  beforeEach(() => sessionStorage.clear());

  it('starts folded, and remembers what was opened', () => {
    expect(loadOpen()).toEqual(noneOpen());
    const o = flip(noneOpen(), 'family', 'fam/umda');
    expect(o.families.has('fam/umda')).toBe(true);
    saveOpen(o);
    expect(loadOpen().families.has('fam/umda')).toBe(true);
    expect(flip(o, 'family', 'fam/umda').families.size).toBe(0);
  });

  it('keeps open classes independent of families and survives corrupt or blocked storage', () => {
    sessionStorage.setItem('tarkeeb.grammar-map', '{');
    expect(loadOpen()).toEqual(noneOpen());
    const open = flip(noneOpen(), 'class', 'class/ism');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    try {
      saveOpen(open);
      expect(loadOpen()).toEqual(noneOpen());
      saveOpen(open);
      expect(asMapOpen(loadOpen())).toEqual({
        families: new Set(),
        classes: new Set(['class/ism']),
      });
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('Open all opens every family and every word class with subclasses', () => {
    const all = allOpen();
    expect(all.families.size).toBe(9);
    expect(all.classes.has('class/ism')).toBe(true);
  });

  it('remembers the camera of the map and the Ṣarf view, never of a construction or a focus view', () => {
    saveViewport({ kind: 'map' }, { x: 1, y: 2, zoom: 0.5 });
    saveViewport({ kind: 'sarf' }, { x: 7, y: 8, zoom: 0.7 });
    expect(loadViewport({ kind: 'sarf' })).toEqual({ x: 7, y: 8, zoom: 0.7 });
    saveViewport({ kind: 'construction', id: 'cx/idafa' }, { x: 3, y: 4, zoom: 1 });
    saveViewport({ kind: 'focus', id: 'role/majrur' }, { x: 5, y: 6, zoom: 1 });
    expect(loadViewport({ kind: 'map' })).toEqual({ x: 1, y: 2, zoom: 0.5 });
    expect(loadViewport({ kind: 'construction', id: 'cx/idafa' })).toBeUndefined();
    expect(loadViewport({ kind: 'focus', id: 'role/majrur' })).toBeUndefined();
  });
});
