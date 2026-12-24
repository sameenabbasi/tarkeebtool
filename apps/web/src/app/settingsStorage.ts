/*
 * Where the settings are kept in this browser: the one place that names their keys, reads them and
 * writes them. index.html reads the theme before the app loads; vite.config.ts gives it the key from
 * here.
 */

export const THEMES = ['light', 'dark', 'system'] as const;
export type Theme = (typeof THEMES)[number];

export const SETTING_KEYS = {
  suggestions: 'tarkeeb.suggestions',
  generatedText: 'tarkeeb.generated-text',
  groupColours: 'tarkeeb.group-colours',
  transliteration: 'tarkeeb.transliteration',
  theme: 'tarkeeb.theme',
} as const;

export type SettingName = keyof typeof SETTING_KEYS;

function read(name: SettingName): string | null {
  try {
    return localStorage.getItem(SETTING_KEYS[name]);
  } catch {
    return null;
  }
}

/** A switch: off until the learner turns it on. */
export const readFlag = (name: Exclude<SettingName, 'theme'>) => read(name) === 'true';

/** Light until the learner picks a theme this version knows. */
export const readTheme = (): Theme => THEMES.find((t) => t === read('theme')) ?? 'light';

export function writeSetting(name: SettingName, value: boolean | Theme | undefined) {
  if (value === undefined) return;
  try {
    localStorage.setItem(SETTING_KEYS[name], String(value));
  } catch {
    // Without storage, the setting lasts for this visit.
  }
}
