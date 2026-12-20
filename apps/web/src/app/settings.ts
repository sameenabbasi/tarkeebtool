import { create } from 'zustand';

/** Preferences for this browser, not part of any sentence. Suggestions, generated text and
 * transliteration are off by default (the editor stays Arabic-first); group colours are on. */
interface Settings {
  /** Suggest a position qualifier (مقدم / مؤخر) in the Inspector. */
  suggestions: boolean;
  /** Show the optional reading panel below the diagram. */
  generatedText: boolean;
  /** Tint each group's words and label in a colour of its own, so related words read together. */
  groupColours: boolean;
  /** A small Latin transliteration under each Arabic label in the diagram and the label picker. */
  transliteration: boolean;
  set: (patch: Partial<Omit<Settings, 'set'>>) => void;
}

const SUGGESTIONS = 'tarkeeb.suggestions';
const GENERATED_TEXT = 'tarkeeb.generated-text';
const GROUP_COLOURS = 'tarkeeb.group-colours';
const TRANSLITERATION = 'tarkeeb.transliteration';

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
  set: (patch) => {
    writeFlag(SUGGESTIONS, patch.suggestions);
    writeFlag(GENERATED_TEXT, patch.generatedText);
    writeFlag(GROUP_COLOURS, patch.groupColours);
    writeFlag(TRANSLITERATION, patch.transliteration);
    set(patch);
  },
}));
