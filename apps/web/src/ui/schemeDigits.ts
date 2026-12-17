import { LATIN_DIGITS } from '@tarkeeb/core';

/**
 * A search field that picks its options by digit (1–9) must let the digits of the Latin scheme be
 * typed: 3 is ع and 7 is ح (core text/latin.ts), and `fa3l` would otherwise pick the third option
 * at its 3. Once the learner has begun a query these two keys type; in an empty field every digit
 * still picks, so a query cannot open with 3 or 7 (e and H are the same letters, and open one).
 *
 * `key` is the character the key types, not its code: on an Arabic layout the 3 key types ٣, which
 * is no letter of the scheme, so it keeps picking (shortcuts follow `e.code`, docs/decisions.md).
 */
export const typesDigit = (key: string, query: string): boolean =>
  query !== '' && LATIN_DIGITS.has(key);
