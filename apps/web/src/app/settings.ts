import { create } from 'zustand';

/** Preferences for this browser, not part of any sentence. All are off by default. */
interface Settings {
  /** Suggest a position qualifier (مقدم / مؤخر) in the Inspector. */
  suggestions: boolean;
  /** Show the optional reading panel below the diagram. */
  generatedText: boolean;
  /** Colour each part by the construction it belongs to (كان, its اسم and خبر share one colour)
   * instead of by its case. */
  groupColours: boolean;
  /** A small Latin transliteration under each Arabic label in the diagram and the label picker. */
  transliteration: boolean;
  set: (patch: Partial<Omit<Settings, 'set'>>) => void;
}

const SUGGESTIONS = 'tarkeeb.suggestions';
const GENERATED_TEXT = 'tarkeeb.generated-text';
const GROUP_COLOURS = 'tarkeeb.group-colours';
const TRANSLITERATION = 'tarkeeb.transliteration';

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'true';
  } catch {
    return false;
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
  groupColours: readFlag(GROUP_COLOURS),
  transliteration: readFlag(TRANSLITERATION),
  set: (patch) => {
    writeFlag(SUGGESTIONS, patch.suggestions);
    writeFlag(GENERATED_TEXT, patch.generatedText);
    writeFlag(GROUP_COLOURS, patch.groupColours);
    writeFlag(TRANSLITERATION, patch.transliteration);
    set(patch);
  },
}));
