import { create } from 'zustand';

export const THEMES = ['light', 'dark', 'system'] as const;
export type Theme = (typeof THEMES)[number];

/** Preferences for this browser, not part of any sentence. Switches are off by default. */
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
  /** Light until the learner picks another; `system` follows the device. */
  theme: Theme;
  set: (patch: Partial<Omit<Settings, 'set'>>) => void;
}

const SUGGESTIONS = 'tarkeeb.suggestions';
const GENERATED_TEXT = 'tarkeeb.generated-text';
const GROUP_COLOURS = 'tarkeeb.group-colours';
const TRANSLITERATION = 'tarkeeb.transliteration';
/** Also read by index.html, before the first paint. */
const THEME = 'tarkeeb.theme';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const readFlag = (key: string) => read(key) === 'true';
const readTheme = () => THEMES.find((t) => t === read(THEME)) ?? 'light';

function write(key: string, value: boolean | Theme | undefined) {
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
  theme: readTheme(),
  set: (patch) => {
    write(SUGGESTIONS, patch.suggestions);
    write(GENERATED_TEXT, patch.generatedText);
    write(GROUP_COLOURS, patch.groupColours);
    write(TRANSLITERATION, patch.transliteration);
    write(THEME, patch.theme);
    set(patch);
  },
}));
