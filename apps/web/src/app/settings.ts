import { create } from 'zustand';

/** Preferences for this browser, not part of any sentence. Both are off by default. */
interface Settings {
  /** Suggest a position qualifier (مقدم / مؤخر) in the Inspector. */
  suggestions: boolean;
  /** Show the optional reading panel below the diagram. */
  generatedText: boolean;
  set: (patch: Partial<Omit<Settings, 'set'>>) => void;
}

const SUGGESTIONS = 'tarkeeb.suggestions';
const GENERATED_TEXT = 'tarkeeb.generated-text';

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
  set: (patch) => {
    writeFlag(SUGGESTIONS, patch.suggestions);
    writeFlag(GENERATED_TEXT, patch.generatedText);
    set(patch);
  },
}));
