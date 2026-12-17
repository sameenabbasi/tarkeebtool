import { type ContentsChapter, latinQuery } from '@tarkeeb/core';

/**
 * Does the Contents panel's filter match this chapter? Its Arabic title, English title or number
 * contains the query as typed (as before), or a query typed in Latin letters, read as Arabic by the
 * scheme of core text/latin.ts, matches its Arabic title: `ibrahim` finds إبراهيم without an Arabic
 * keyboard. A number alone (`3`) is only ever a number. An empty filter matches every chapter.
 */
export function chapterMatches(
  c: Pick<ContentsChapter, 'titleAr' | 'title' | 'num'>,
  filter: string,
): boolean {
  const q = filter.trim().toLowerCase();
  if (!q) return true;
  return (
    (c.titleAr ?? '').includes(q) ||
    (c.title ?? '').toLowerCase().includes(q) ||
    (c.num ?? '').includes(q) ||
    (latinQuery(filter)?.match(c.titleAr ?? '') ?? null) !== null
  );
}
