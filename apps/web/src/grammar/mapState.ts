import { type GraphView, type MapOpen, registry } from '@tarkeeb/core';
import type { Viewport } from '@xyflow/react';
import { viewKey } from './routes.ts';

/**
 * What the map has open and where its camera was, kept for this tab (sessionStorage): coming back
 * out of a construction finds the map as it was left.
 */
const KEY = 'tarkeeb.grammar-map';

interface Saved {
  families?: string[];
  classes?: string[];
  viewports?: Record<string, Viewport>;
}

function read(): Saved {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Saved;
  } catch {
    return {};
  }
}

function write(patch: Saved) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
  } catch {
    // Storage full or blocked: the map still works, it just won't be remembered.
  }
}

export interface Open {
  families: ReadonlySet<string>;
  classes: ReadonlySet<string>;
}

/** The map starts with every family folded and only the root word classes showing. */
export function loadOpen(): Open {
  const s = read();
  return { families: new Set(s.families ?? []), classes: new Set(s.classes ?? []) };
}

export function saveOpen(open: Open) {
  write({ families: [...open.families], classes: [...open.classes] });
}

/** Everything open: every family, every word class that has subclasses. */
export function allOpen(): Open {
  return {
    families: new Set(registry.families.map((f) => f.id)),
    classes: new Set(registry.classes.map((c) => c.parent).filter((p): p is string => Boolean(p))),
  };
}

export const noneOpen = (): Open => ({ families: new Set(), classes: new Set() });

/** Opens or closes one family or word class. */
export function flip(open: Open, kind: 'family' | 'class', id: string): Open {
  const key = kind === 'family' ? 'families' : 'classes';
  const set = new Set(open[key]);
  if (set.has(id)) set.delete(id);
  else set.add(id);
  return { ...open, [key]: set };
}

export const asMapOpen = (open: Open): MapOpen => ({
  families: open.families,
  classes: open.classes,
});

/**
 * Only the map, the overview and the Ṣarf view remember their camera; a construction and a focus
 * view always fit. The focus view never touches what the map keeps (its open families, its
 * camera), so leaving it finds the map (or the Ṣarf view) as it was left.
 */
const remembers = (v: GraphView) => v.kind === 'map' || v.kind === 'overview' || v.kind === 'sarf';

export function loadViewport(v: GraphView): Viewport | undefined {
  return remembers(v) ? read().viewports?.[viewKey(v)] : undefined;
}

export function saveViewport(v: GraphView, vp: Viewport) {
  if (!remembers(v)) return;
  write({ viewports: { ...read().viewports, [viewKey(v)]: vp } });
}
