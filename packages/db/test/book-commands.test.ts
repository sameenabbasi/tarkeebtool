import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDb } from '../src/client.ts';

// Run the command entry points with real files but no connection or database writes.
const end = vi.hoisted(() => vi.fn());
vi.mock('../src/client.ts', () => ({
  createDb: vi.fn(() => ({ db: {}, client: { end } })),
}));
vi.mock(import('../src/books.ts'), async (original) => ({
  ...(await original()),
  get booksDir() {
    return join(dir, 'public');
  },
  get privateBooksDir() {
    return join(dir, 'private');
  },
  importBook: vi.fn(),
  pruneBooks: vi.fn(),
}));

let dir: string;
const books = await import('../src/books.ts');
const sentences = [{ text: 'قَامَ زَيْدٌ' }];
const reader = { format: 'tarkeeb-book/1', slug: 'reader', title: 'Reader', sentences };
const report = { slug: 'reader', sentences: 1, added: 0, changed: 0, removed: 0, starting: 0 };

function write(name: string, data: unknown) {
  const file = join(dir, name);
  writeFileSync(file, JSON.stringify(data));
  return file;
}

const originalArgv = process.argv;
function args(...paths: string[]) {
  process.argv = ['node', 'command', ...paths];
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  dir = mkdtempSync(join(tmpdir(), 'book-commands-'));
  mkdirSync(books.booksDir);
  vi.stubEnv('INIT_CWD', dir);
  args();
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  process.argv = originalArgv;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

describe('discoverBooks and readBook', () => {
  it('lists only book files and folders in name order; a missing private library is empty', async () => {
    const single = write('public/z.json', reader);
    mkdirSync(join(books.booksDir, 'a'));
    const nested = write('public/a/book.json', reader);
    mkdirSync(join(books.booksDir, 'other'));
    write('public/other/chapter.json', {});
    write('public/readme.txt', {});
    expect(await books.discoverBooks(books.booksDir)).toEqual([nested, single]);
    expect(await books.discoverBooks(books.privateBooksDir)).toEqual([]);
  });

  it('throws structured issues with the file and sentence location', async () => {
    const file = write('invalid.json', { ...reader, sentences: [{ text: 'abc' }] });
    await expect(books.readBook(file)).rejects.toMatchObject({
      file,
      issues: [{ path: 'reader › sentence 1', message: 'No Arabic letters: “abc”' }],
      message: `${file}: 1 problem(s)\n  reader › sentence 1: No Arabic letters: “abc”`,
    });
  });
});

describe('check-books', () => {
  it('checks public books by default and prints section ranges and Arabic fallbacks', async () => {
    write('public/reader.json', {
      ...reader,
      chapters: [
        { key: 'intro', titleAr: 'مقدمة', sentences },
        {
          key: 'one',
          num: '1',
          title: 'One',
          sections: [
            { key: 'a', num: '1.1', title: 'Opening', sentences },
            { key: 'b', titleAr: 'خاتمة', sentences },
          ],
        },
      ],
      sentences: undefined,
    });
    await import('../src/check-books.ts');
    expect(vi.mocked(console.log).mock.calls.flat()).toEqual([
      '✓ reader — Reader: 2 chapters · 3 sentences',
      '  intro مقدمة: 1–1',
      '  1 One: 2–3, 2 sections',
      '    1.1 Opening: 2–2',
      '    — خاتمة: 3–3',
    ]);
    expect(createDb).not.toHaveBeenCalled();
  });

  it('reports issues by slug or file and finishes checking all requested paths before exiting', async () => {
    write('bad.json', { ...reader, sentences: [{ text: 'abc' }] });
    const missing = write('missing.json', { ...reader, slug: undefined });
    write('good.json', { ...reader, title: undefined, titleAr: 'كتاب' });
    args('bad.json', 'missing.json', 'good.json');
    await expect(import('../src/check-books.ts')).rejects.toThrow('exit 1');
    expect(console.error).toHaveBeenCalledWith('✗ reader: 1 problem(s)');
    expect(console.error).toHaveBeenCalledWith('  reader › sentence 1: No Arabic letters: “abc”');
    expect(console.error).toHaveBeenCalledWith(`✗ ${missing}: 1 problem(s)`);
    expect(console.log).toHaveBeenCalledWith('✓ reader — كتاب: 1 sentence');
  });

  it('resolves paths from the current directory outside npm', async () => {
    vi.stubEnv('INIT_CWD', undefined);
    args(relative(process.cwd(), write('reader.json', reader)));
    await import('../src/check-books.ts');
    expect(console.log).toHaveBeenCalledWith('✓ reader — Reader: 1 sentence');
  });
});

describe('import', () => {
  it('requires paths before connecting', async () => {
    await expect(import('../src/import.ts')).rejects.toThrow('exit 2');
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('usage: npm run db:import'));
    expect(createDb).not.toHaveBeenCalled();
  });

  it('assembles a folder relative to the npm caller and reports the changes', async () => {
    write('public/book.json', {
      ...reader,
      sentences: undefined,
      chapters: [{ file: 'part.json' }],
    });
    write('public/part.json', {
      format: 'tarkeeb-chapter/1',
      key: 'part',
      title: 'Part',
      sentences,
    });
    args('public');
    vi.mocked(books.importBook).mockResolvedValueOnce({ ...report, added: 1 });
    await import('../src/import.ts');
    expect(books.importBook).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        slug: 'reader',
        sentences: [expect.objectContaining({ position: 1, text: 'قَامَ زَيْدٌ' })],
      }),
    );
    expect(console.log).toHaveBeenCalledWith(
      'imported reader: 1 sentence(s), 1 new, 0 changed, 0 removed',
    );
    expect(end).toHaveBeenCalledOnce();
  });

  it('propagates a refusal and closes the client outside npm', async () => {
    vi.stubEnv('INIT_CWD', undefined);
    args(relative(process.cwd(), write('reader.json', reader)));
    vi.mocked(books.importBook).mockRejectedValueOnce(new Error('blocked'));
    await expect(import('../src/import.ts')).rejects.toThrow('blocked');
    expect(end).toHaveBeenCalledOnce();
  });
});

describe('seed', () => {
  it('validates all public and private books before importing or pruning anything', async () => {
    write('public/reader.json', reader);
    mkdirSync(books.privateBooksDir);
    const bad = write('private/invalid.json', {});
    await expect(import('../src/seed.ts')).rejects.toMatchObject({ file: bad });
    expect(books.importBook).not.toHaveBeenCalled();
    expect(books.pruneBooks).not.toHaveBeenCalled();
    expect(end).toHaveBeenCalledOnce();
  });

  it('reports edits and removals without zero counts', async () => {
    write('public/reader.json', reader);
    vi.mocked(books.importBook).mockResolvedValueOnce({ ...report, changed: 1, removed: 2 });
    vi.mocked(books.pruneBooks).mockResolvedValueOnce({ pruned: [], kept: [] });
    await import('../src/seed.ts');
    expect(console.log).toHaveBeenCalledWith('seeded reader: 1 sentence(s) (1 changed, 2 removed)');
  });

  it('reports imports, pruning, and unlisted books protected by learner work', async () => {
    write('public/reader.json', reader);
    mkdirSync(books.privateBooksDir);
    write('private/extra.json', { ...reader, slug: 'extra' });
    vi.mocked(books.importBook)
      .mockResolvedValueOnce(report)
      .mockResolvedValueOnce({ ...report, slug: 'extra', added: 1, starting: 1 });
    vi.mocked(books.pruneBooks).mockResolvedValueOnce({ pruned: ['gone'], kept: ['saved'] });
    await import('../src/seed.ts');
    expect(books.pruneBooks).toHaveBeenCalledWith(expect.anything(), ['reader', 'extra']);
    expect(vi.mocked(console.log).mock.calls.flat()).toEqual([
      'seeded reader: 1 sentence(s)',
      'seeded extra: 1 sentence(s) (1 new, 1 starting analyses)',
      'removed gone: no file names it and no one has work in it',
    ]);
    expect(console.warn).toHaveBeenCalledWith(
      'kept saved: no file names it any more, but learners have work in it',
    );
    expect(end).toHaveBeenCalledOnce();
  });
});
