import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { useSettings } from './app/settings.ts';

/** jsdom has no ResizeObserver (the tab pill measures with it); a no-op stands in for tests. */
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

// Unmount what each test rendered (vitest runs without globals, so Testing Library can't).
afterEach(cleanup);

// The suites describe the full analysis view (class and role rows, case colours); the study view
// (one label per word, colour by construction) is the app's default and has its own tests.
beforeEach(() => useSettings.setState({ oneLabel: false, groupColours: false }));
