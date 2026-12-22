import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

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
