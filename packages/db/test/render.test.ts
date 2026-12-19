import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { pageCount, renderPage, textLayer } from '../src/book-ai/render.ts';

const run = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', async () => {
  const { promisify } = await import('node:util');
  return { execFile: Object.assign(vi.fn(), { [promisify.custom]: run }) };
});

it('asks Poppler for the page count, a single PNG, and the same page’s UTF-8 text layer', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'render-test-'));
  try {
    const pdf = join(dir, 'a book.pdf');
    const image = Buffer.from([137, 80, 78, 71]);
    const base = join(dir, 'p300-7');
    run
      .mockClear()
      .mockResolvedValueOnce({ stdout: 'Title: Book\nPages:     12\nEncrypted: no' })
      .mockImplementationOnce(async () => {
        await writeFile(`${base}.png`, image);
        return { stdout: '' };
      })
      .mockResolvedValueOnce({ stdout: 'نص' });
    expect(await pageCount(pdf)).toBe(12);
    expect(await renderPage(pdf, 7, 300, dir)).toEqual(image);
    expect(await textLayer(pdf, 7)).toBe('نص');
    expect(run.mock.calls.map(([cmd, args]) => [cmd, args])).toEqual([
      ['pdfinfo', [pdf]],
      ['pdftoppm', ['-r', '300', '-png', '-f', '7', '-l', '7', '-singlefile', pdf, base]],
      ['pdftotext', ['-enc', 'UTF-8', '-f', '7', '-l', '7', pdf, '-']],
    ]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('rejects output without a page count', async () => {
  run.mockResolvedValueOnce({ stdout: 'Title: Pages: 12' });
  await expect(pageCount('a.pdf')).rejects.toThrow('pdfinfo: no page count for a.pdf');
});

it.each([
  [{ code: 'ENOENT' }, 'pdfinfo not found: it comes from poppler-utils in the devenv shell'],
  [{ stderr: 'corrupt file', message: 'failed' }, 'pdfinfo failed: corrupt file'],
  [{ message: 'killed' }, 'pdfinfo failed: killed'],
])('explains a failed tool invocation: %j', async (e, message) => {
  run.mockRejectedValueOnce(e);
  await expect(pageCount('a.pdf')).rejects.toThrow(message);
});
