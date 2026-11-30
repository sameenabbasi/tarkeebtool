import { constructionOf, type GraphView, graphTermOf } from '@tarkeeb/core';

/** Where the Grammar map lives; each view has its own address (Back goes to the last view). */
export const GRAMMAR_PATH = '/grammar';

const FOCUS = 'focus/';

/**
 * `/grammar`, `/grammar/overview`, `/grammar/sarf` (word forms), `/grammar/cx/idafa` (a
 * construction's own id), `/grammar/focus/role/majrur` (one term's links).
 */
export function viewPath(v: GraphView): string {
  if (v.kind === 'map') return GRAMMAR_PATH;
  if (v.kind === 'overview') return `${GRAMMAR_PATH}/overview`;
  if (v.kind === 'sarf') return `${GRAMMAR_PATH}/sarf`;
  if (v.kind === 'focus') return `${GRAMMAR_PATH}/${FOCUS}${v.id}`;
  return `${GRAMMAR_PATH}/${v.id}`;
}

/** A focus view's address, with its question (`?can=<term id>`) when one is asked. */
export const focusPath = (id: string, can?: string | null) =>
  `${viewPath({ kind: 'focus', id })}${can ? `?can=${can}` : ''}`;

/** The view an address under /grammar shows (the router's splat), or null if there is none. */
export function viewFromPath(splat: string | undefined): GraphView | null {
  const s = (splat ?? '').replace(/^\/+|\/+$/g, '');
  if (!s) return { kind: 'map' };
  if (s === 'overview') return { kind: 'overview' };
  if (s === 'sarf') return { kind: 'sarf' };
  if (s.startsWith(FOCUS)) {
    const id = s.slice(FOCUS.length);
    return graphTermOf(id) ? { kind: 'focus', id } : null;
  }
  return constructionOf(s) ? { kind: 'construction', id: s } : null;
}

/** Is this address (the splat) meant for a focus view, known or not? */
export const isFocusPath = (splat: string | undefined) =>
  (splat ?? '').replace(/^\/+/, '').startsWith(FOCUS);

/** One string per view, for keys and caches (a focus view never shares a construction's). */
export const viewKey = (v: GraphView) =>
  v.kind === 'construction' ? v.id : v.kind === 'focus' ? `focus:${v.id}` : v.kind;
