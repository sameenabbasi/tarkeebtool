import { create } from 'zustand';
import {
  readFlag,
  readTheme,
  SETTING_KEYS,
  type SettingName,
  type Theme,
  writeSetting,
} from './settingsStorage.ts';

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

const NAMES = Object.keys(SETTING_KEYS) as SettingName[];

export const useSettings = create<Settings>()((set) => ({
  suggestions: readFlag('suggestions'),
  generatedText: readFlag('generatedText'),
  groupColours: readFlag('groupColours'),
  transliteration: readFlag('transliteration'),
  theme: readTheme(),
  set: (patch) => {
    for (const name of NAMES) writeSetting(name, patch[name]);
    set(patch);
  },
}));
