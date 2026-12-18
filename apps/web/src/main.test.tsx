import { act } from '@testing-library/react';
import * as client from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { watchKeyboard } from './ui/keyboard.ts';

vi.mock('react-dom/client', { spy: true });
vi.mock('./app/App.tsx', () => ({ App: () => <main>Tarkeeb</main> }));
vi.mock('./ui/keyboard.ts', () => ({ watchKeyboard: vi.fn() }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.resetModules();
});

it('refuses to start without a root element', async () => {
  await expect(import('./main.tsx')).rejects.toThrow('#root missing');
  expect(watchKeyboard).not.toHaveBeenCalled();
});

it('mounts the application in #root and starts keyboard tracking once', async () => {
  const root = document.createElement('div');
  root.id = 'root';
  document.body.append(root);
  const create = vi.mocked(client.createRoot);
  try {
    await act(async () => {
      await import('./main.tsx');
    });
    expect(root.querySelector('main')?.textContent).toBe('Tarkeeb');
    expect(watchKeyboard).toHaveBeenCalledOnce();
  } finally {
    act(() => create.mock.results[0]?.value.unmount());
    root.remove();
  }
});
