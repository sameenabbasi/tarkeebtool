import { afterEach, expect, it, vi } from 'vitest';
import { download } from './download.ts';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('downloads the original Arabic text under the requested filename before releasing the blob URL', async () => {
  const url = 'blob:https://example.org/export';
  const createObjectURL = vi.fn((_blob: Blob) => url);
  const revokeObjectURL = vi.fn();
  vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    expect(this.href).toBe(url);
    expect(this.download).toBe('sentence.txt');
    expect(revokeObjectURL).not.toHaveBeenCalled();
  });
  const text = 'الإعراب\nذَهَبَ: فعل ماض.';
  download('sentence.txt', text, 'text/plain;charset=utf-8');

  expect(click).toHaveBeenCalledOnce();
  expect(revokeObjectURL).toHaveBeenCalledWith(url);
  const blob = createObjectURL.mock.calls[0]?.[0];
  expect(blob?.type).toBe('text/plain;charset=utf-8');
  expect(await blob?.text()).toBe(text);
});
