import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  vi.resetModules();
});

it('defaults suggestions off and keeps an explicit choice across visits and unrelated patches', async () => {
  const { useSettings } = await import('./settings.ts');
  expect(useSettings.getState().suggestions).toBe(false);
  useSettings.getState().set({ suggestions: true });
  useSettings.getState().set({});
  vi.resetModules();
  const next = await import('./settings.ts');
  expect(next.useSettings.getState().suggestions).toBe(true);
  next.useSettings.getState().set({ suggestions: false });
  expect(localStorage.getItem('tarkeeb.suggestions')).toBe('false');
});

it('keeps suggestions for this visit when storage is unavailable', async () => {
  vi.stubGlobal('localStorage', undefined);
  const { useSettings } = await import('./settings.ts');
  expect(useSettings.getState().suggestions).toBe(false);
  useSettings.getState().set({ suggestions: true });
  expect(useSettings.getState().suggestions).toBe(true);
});
