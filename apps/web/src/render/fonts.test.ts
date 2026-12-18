import { afterEach, expect, it, vi } from 'vitest';
import { embeddedAmiriCss } from './fonts.ts';

afterEach(() => vi.unstubAllGlobals());

it('embeds the regular and bold Amiri files with their respective weights', async () => {
  vi.stubGlobal('fetch', async (url: string) => ({
    blob: async () =>
      new Blob([url.includes('400-normal') ? 'regular' : 'bold'], { type: 'font/woff2' }),
  }));
  const css = await embeddedAmiriCss();
  for (const [weight, bytes] of [
    [400, 'regular'],
    [700, 'bold'],
  ] as const) {
    expect(css).toContain(
      `@font-face{font-family:Amiri;font-weight:${weight};src:url(data:font/woff2;base64,${btoa(bytes)}) format('woff2')}`,
    );
  }
});

it('rejects the export when a font cannot be read', async () => {
  const error = new DOMException('unreadable font', 'NotReadableError');
  vi.stubGlobal('fetch', async () => ({ blob: async () => new Blob() }));
  vi.stubGlobal(
    'FileReader',
    class {
      error = error;
      onerror?: () => void;
      readAsDataURL() {
        this.onerror?.();
      }
    },
  );
  await expect(embeddedAmiriCss()).rejects.toBe(error);
});
