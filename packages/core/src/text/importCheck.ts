/**
 * Checks a line of Arabic text before it is imported as a sentence (spec gap G31: PDF text
 * layers corrupt Arabic). It flags what extraction typically breaks; it never changes the text.
 */
export interface ImportIssue {
  code:
    | 'not-nfc'
    | 'no-arabic'
    | 'presentation-form'
    | 'private-use'
    | 'stray-mark'
    | 'known-corruption';
  message: string;
  at?: number;
}

const ARABIC_LETTER = /[\u0621-\u064A\u0671-\u06D3]/u;
/** Presentation forms, except the ornate parentheses U+FD3E–FD3F: real punctuation with no
 * base-letter equivalent, used around Qur'anic quotations. */
const PRESENTATION = /[\uFB50-\uFD3D\uFD40-\uFDFF\uFE70-\uFEFF]/u;
const PRIVATE_USE = /[\uE000-\uF8FF]/u;
/** A combining mark with no letter before it: at the start, or after a space or punctuation. */
const STRAY_MARK =
  /(?:^|[\s.,\u060C\u061B:!?\u061F\u00AB\u00BB()\uFD3E\uFD3F"'-])[\u064B-\u065F\u0670]/u;
/** Corruptions seen in the Qiṣaṣ PDF's text layer (spec §13.5): لا → ال, the أ after ال lost. */
const KNOWN = [/(^|\s)الصنام/u, /(^|\s)االصنام/u];

export function checkImportText(text: string): ImportIssue[] {
  const out: ImportIssue[] = [];
  if (text !== text.normalize('NFC'))
    out.push({ code: 'not-nfc', message: 'Text is not NFC-normalised' });
  if (!ARABIC_LETTER.test(text)) out.push({ code: 'no-arabic', message: 'No Arabic letters' });
  const pres = PRESENTATION.exec(text);
  if (pres)
    out.push({
      code: 'presentation-form',
      message: `Arabic presentation form U+${pres[0].codePointAt(0)?.toString(16).toUpperCase()} (use the base letters)`,
      at: pres.index,
    });
  const pua = PRIVATE_USE.exec(text);
  if (pua)
    out.push({
      code: 'private-use',
      message: 'Private-use glyph (a font-specific character, e.g. from a PDF)',
      at: pua.index,
    });
  const stray = STRAY_MARK.exec(text);
  if (stray)
    out.push({
      code: 'stray-mark',
      message: 'A vowel mark has no letter to sit on',
      at: stray.index + stray[0].length - 1, // The mark is the last code unit of the match.
    });
  for (const re of KNOWN) {
    const m = re.exec(text);
    if (m)
      out.push({
        code: 'known-corruption',
        message: `Looks like PDF extraction damage: “${m[0].trim()}”`,
        at: m.index,
      });
  }
  return out;
}
