import { create } from 'zustand';

/** Preferences for this browser, not part of any sentence. Suggestions, generated text and
 * transliteration are off by default (the editor stays Arabic-first); the study view (one label,
 * colour by construction) is on. */
interface Settings {
  /** Suggest a position qualifier (مقدم / مؤخر) in the Inspector. */
  suggestions: boolean;
  /** Show the optional reading panel below the diagram. */
  generatedText: boolean;
  /** Colour each part by the construction it belongs to (كان, its اسم and خبر share one colour)
   * instead of by its case. */
  groupColours: boolean;
  /** One label per word (its most specific) and per group (its role), the word's bracket right
   * under it: the study view. Off: the class and role rows of the full analysis. */
  oneLabel: boolean;
  /** A small Latin transliteration under each Arabic label in the diagram and the label picker. */
  transliteration: boolean;
  set: (patch: Partial<Omit<Settings, 'set'>>) => void;
}

const SUGGESTIONS = 'tarkeeb.suggestions';
const GENERATED_TEXT = 'tarkeeb.generated-text';
const GROUP_COLOURS = 'tarkeeb.group-colours';
const TRANSLITERATION = 'tarkeeb.transliteration';
const ONE_LABEL = 'tarkeeb.one-label';

function readFlag(key: string, fallback = false): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === 'true';
  } catch {
    return fallback;
  }
}

function writeFlag(key: string, value: boolean | undefined) {
  if (value === undefined) return;
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Without storage, the setting lasts for this visit.
  }
}

export const useSettings = create<Settings>()((set) => ({
  suggestions: readFlag(SUGGESTIONS),
  generatedText: readFlag(GENERATED_TEXT),
  groupColours: readFlag(GROUP_COLOURS, true),
  transliteration: readFlag(TRANSLITERATION),
  oneLabel: readFlag(ONE_LABEL, true),
  set: (patch) => {
    writeFlag(SUGGESTIONS, patch.suggestions);
    writeFlag(GENERATED_TEXT, patch.generatedText);
    writeFlag(GROUP_COLOURS, patch.groupColours);
    writeFlag(TRANSLITERATION, patch.transliteration);
    writeFlag(ONE_LABEL, patch.oneLabel);
    set(patch);
  },
}));
