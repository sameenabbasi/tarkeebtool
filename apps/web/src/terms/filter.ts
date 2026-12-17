import { searchTerms } from '@tarkeeb/core';

/**
 * The terms the My terms search box shows: the core search over Arabic, English and id, so a query
 * typed in Latin letters finds a custom term by its Arabic label too (`mqsm bh` finds مقسم به). The
 * list keeps its own order and kinds; only what matches stays. An empty query keeps every term.
 */
export function matchingTerms<T extends { id: string; ar: string; en?: string | null }>(
  all: readonly T[],
  query: string,
): T[] {
  const matching = new Set(
    searchTerms(
      all.map((t) => ({ id: t.id, ar: t.ar, ...(t.en ? { en: t.en } : {}) })),
      query,
    ).map((t) => t.id),
  );
  return all.filter((t) => matching.has(t.id));
}
