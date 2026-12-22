import { useSettings } from './settings.ts';

const media = () =>
  typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

/**
 * Keeps `data-theme` on the page (styles/tokens.css) in step with the setting and, on `system`,
 * the device. The inline script in index.html applies the same rule first, so a dark page never
 * flashes light: change both together. Returns a stop.
 */
export function watchTheme(): () => void {
  const device = media();
  const apply = () => {
    const { theme } = useSettings.getState();
    const dark = theme === 'dark' || (theme === 'system' && device?.matches === true);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  };
  apply();
  const unsubscribe = useSettings.subscribe(apply);
  device?.addEventListener('change', apply);
  return () => {
    unsubscribe();
    device?.removeEventListener('change', apply);
  };
}
