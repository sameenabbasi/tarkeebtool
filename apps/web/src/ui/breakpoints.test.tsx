import { renderHook } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { MEDIA, usePhone, useRail } from './breakpoints.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  { screen: 'narrow window', matches: [MEDIA.compact], phone: true, rail: false },
  { screen: 'short desktop', matches: [MEDIA.short], phone: false, rail: false },
  { screen: 'tablet', matches: [MEDIA.touch], phone: false, rail: false },
  { screen: 'landscape phone', matches: [MEDIA.short, MEDIA.touch], phone: true, rail: true },
])('chooses the phone chrome and action rail for a $screen', ({ matches, phone, rail }) => {
  const active = new Set<string>(matches);
  vi.stubGlobal('matchMedia', (q: string) =>
    Object.assign(new EventTarget(), { matches: active.has(q) }),
  );
  const { result } = renderHook(() => ({ phone: usePhone(), rail: useRail() }));
  expect(result.current).toEqual({ phone, rail });
});

function Chrome() {
  return usePhone() ? 'Phone' : 'Wide';
}

it('uses wide layout for server markup before the client checks the viewport', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  expect(renderToStaticMarkup(<Chrome />)).toBe('Wide');
});
