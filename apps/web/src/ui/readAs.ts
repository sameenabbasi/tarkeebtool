import { arabicReading } from '@tarkeeb/core';

/**
 * The sentence a "nothing matches" message ends with when the query was typed in Latin letters and
 * read as Arabic (core text/latin.ts, docs/latin-search.md): " Read as مبتدا." It says what was
 * looked for, so a miss can be mended. Empty for anything else: Arabic, English, or too short a
 * reading to say anything.
 */
export const readAs = (query: string): string => {
  const reading = arabicReading(query);
  return reading ? ` Read as ${reading}.` : '';
};
