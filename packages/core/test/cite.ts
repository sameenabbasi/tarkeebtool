/**
 * Matching a line quoted from a book against generated text (test/corpus, Solving Tarkeeb). Only
 * the Arabic words count, in order: the books vary their own English frame ("and", "along with
 * its", "joins", "becomes"), and quoted words are set aside.
 */

/**
 * The Arabic words of a line, in order: quoted words («…», “…”, "…") and everything that is not
 * Arabic are set aside; diacritics and tatweel are stripped and hamza and yaa forms folded.
 */
export function arabicWords(line: string): string[] {
  return line
    .normalize('NFC')
    .replace(/«[^»]*»|“[^”]*”|"[^"]*"/g, ' ')
    .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .split(/[^ء-ي]+/)
    .filter(Boolean);
}

/** Do the cited words all appear, in order, in the line? */
export const says = (line: string[], cite: string[]) => {
  let i = 0;
  for (const w of line) if (w === cite[i]) i++;
  return cite.length > 0 && i === cite.length;
};
