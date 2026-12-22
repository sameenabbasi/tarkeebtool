import { act } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSettings } from './settings.ts';
import { watchTheme } from './theme.ts';

const shown = () => document.documentElement.dataset.theme;
let stop = () => {};

function device(dark: boolean) {
  const query = Object.assign(new EventTarget(), { matches: dark });
  vi.stubGlobal('matchMedia', () => query);
  return (next: boolean) => {
    query.matches = next;
    query.dispatchEvent(new Event('change'));
  };
}

beforeEach(() => useSettings.setState({ theme: 'light' }));
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

it('shows the chosen theme whatever the device prefers', () => {
  device(true);
  stop = watchTheme();
  expect(shown()).toBe('light');
  act(() => useSettings.getState().set({ theme: 'dark' }));
  expect(shown()).toBe('dark');
});

it('follows the device on system, until stopped', () => {
  const change = device(true);
  useSettings.setState({ theme: 'system' });
  stop = watchTheme();
  expect(shown()).toBe('dark');
  change(false);
  expect(shown()).toBe('light');
  stop();
  change(true);
  expect(shown()).toBe('light');
});

it('is light on system where the device cannot say', () => {
  vi.stubGlobal('matchMedia', undefined);
  useSettings.setState({ theme: 'system' });
  stop = watchTheme();
  expect(shown()).toBe('light');
});
