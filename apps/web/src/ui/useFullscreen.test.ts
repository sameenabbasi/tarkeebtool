import { act, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFullscreen } from './useFullscreen.ts';

// jsdom lacks the element fullscreen API. As in a browser, the change event confirms entry/exit.
function fullscreenChange(element: Element | null) {
  Object.assign(document, { fullscreenElement: element });
  fireEvent(document, new Event('fullscreenchange'));
}

afterEach(() => {
  for (const key of ['fullscreenElement', 'fullscreenEnabled', 'exitFullscreen']) {
    Reflect.deleteProperty(document, key);
  }
});

describe('useFullscreen', () => {
  it('follows native fullscreen for its own element only, including browser-initiated exits', () => {
    const exitFullscreen = vi.fn();
    Object.assign(document, { fullscreenEnabled: true, exitFullscreen });
    const current = document.createElement('section');
    current.requestFullscreen = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useFullscreen({ current }));
    act(result.current.toggle);
    expect(current.requestFullscreen).toHaveBeenCalledOnce();
    expect(result.current.on).toBe(false);
    fullscreenChange(current);
    expect(result.current.mode).toBe('screen');
    act(result.current.toggle);
    expect(exitFullscreen).toHaveBeenCalledOnce();
    fullscreenChange(null);
    expect(result.current.on).toBe(false);
    fullscreenChange(current);
    fullscreenChange(document.body);
    expect(result.current.mode).toBe('off');
  });

  it('ignores toggles before the target mounts and toggles window mode without the API', () => {
    const ref = { current: null as HTMLElement | null };
    const { result } = renderHook(() => useFullscreen(ref));
    act(result.current.toggle);
    expect(result.current.on).toBe(false);
    ref.current = document.createElement('section');
    act(result.current.toggle);
    expect(result.current.mode).toBe('window');
    act(result.current.toggle);
    expect(result.current.on).toBe(false);
  });

  it('falls back after a refused request; Escape but not other keys leaves window mode', async () => {
    Object.assign(document, { fullscreenEnabled: true });
    const current = document.createElement('section');
    current.requestFullscreen = vi.fn().mockRejectedValue(new TypeError('Denied'));
    const { result } = renderHook(() => useFullscreen({ current }));
    await act(async () => result.current.toggle());
    expect(current.requestFullscreen).toHaveBeenCalledOnce();
    fullscreenChange(null);
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(result.current.mode).toBe('window');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(result.current.on).toBe(false);
  });
});
