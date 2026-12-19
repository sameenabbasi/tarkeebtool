import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PageReadingT, ReadLineT, StructureT } from '../src/book-ai/schemas.ts';

// Run the entry point against real, isolated files and the real book-format checker.
let root: string;
let work: string;
let bookDir: string;
const file = '01.json';
const args = ['story.pdf', `stories/${file}`];
const format = vi.fn();
const renderPage = vi.fn(async (_pdf: string, page: number, dpi: number, _dir: string) =>
  Buffer.from(`${page}:${dpi}`),
);
const pageCount = vi.fn();
const createDb = vi.fn();
const end = vi.fn();
const importBook = vi.fn();
const readBook = vi.fn();
const reconcilePages = vi.fn();

vi.mock('../src/book-ai/write.ts', async (original) => ({
  ...(await original<typeof import('../src/book-ai/write.ts')>()),
  get repoRoot() {
    return root;
  },
}));
vi.mock('../src/env.ts', () => ({ openRouterKey: () => 'fake' }));
vi.mock('../src/client.ts', () => ({ createDb }));
vi.mock('../src/books.ts', async (original) => {
  const real = await original<typeof import('../src/books.ts')>();
  return { ...real, importBook, readBook: readBook.mockImplementation(real.readBook) };
});
vi.mock('../src/book-ai/guards.ts', async (original) => {
  const real = await original<typeof import('../src/book-ai/guards.ts')>();
  return { ...real, reconcilePages: reconcilePages.mockImplementation(real.reconcilePages) };
});
vi.mock('../src/book-ai/render.ts', () => ({ pageCount, renderPage, textLayer: async () => '' }));
vi.mock('node:child_process', async () => {
  const { promisify } = await import('node:util');
  return { execFile: Object.assign(vi.fn(), { [promisify.custom]: format }) };
});

const line = (text: string): ReadLineT => ({ text, role: 'body', number: null, citations: [] });
const first = line('كان هنا.');
const reading: PageReadingT = { printedPage: null, lines: [first] };
const structure = (...lines: ReadLineT[]): StructureT => ({
  book: { titleAr: 'قصص', authorAr: null },
  chapter: { key: '1', num: '1', titleAr: 'قصة', titleLatin: null },
  sections: [
    {
      key: 'text',
      num: null,
      titleAr: 'قصة',
      sentences: lines.map(({ text }) => ({ text, kind: 'text', note: null })),
    },
  ],
  doubts: [],
});
const response = (data: unknown) =>
  Response.json({
    choices: [{ message: { content: JSON.stringify(data) } }],
    usage: { cost: 0.01 },
  });
const fetch = vi.fn<typeof globalThis.fetch>();
const json = async (path: string) => JSON.parse(await readFile(path, 'utf8'));
const report = () => json(join(work, 'report.json'));

beforeEach(async () => {
  vi.clearAllMocks();
  root = await mkdtemp(join(tmpdir(), 'books-ai-test-'));
  work = join(root, 'data/ai/stories/01');
  bookDir = join(root, 'stories');
  await mkdir(bookDir);
  await writeFile(join(root, 'story.pdf'), 'fake');
  vi.stubEnv('INIT_CWD', root);
  pageCount.mockResolvedValue(1);
  format.mockResolvedValue({});
  createDb.mockReturnValue({ db: {}, client: { end } });
  importBook.mockResolvedValue({ slug: 'stories', sentences: 1, added: 1, changed: 0, removed: 0 });
  fetch.mockReset().mockImplementation(async (_url, init) => {
    const name = JSON.parse(String(init?.body)).response_format.json_schema.name;
    if (name === 'page_reading') return response(reading);
    if (name === 'chapter_structure') return response(structure(first));
    throw new Error(`Unexpected request: ${name}`);
  });
  vi.stubGlobal('fetch', fetch);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

async function run(...argv: string[]) {
  const { argv: original, exitCode } = process;
  process.argv = [process.execPath, 'books-ai.ts', ...argv];
  process.exitCode = 0;
  try {
    vi.resetModules();
    await import('../src/books-ai.ts');
    return process.exitCode;
  } finally {
    process.argv = original;
    process.exitCode = exitCode;
  }
}

it.each([
  { argv: [], message: 'usage:' },
  { argv: ['story.pdf', 'stories/book.json'], message: 'a chapter file' },
  { argv: ['story.pdf', 'stories/a.txt'], message: 'a chapter file' },
  { argv: ['story.pdf', 'Bad_Name/01.json'], message: 'a chapter file' },
  { argv: ['missing.pdf', 'stories/01.json'], message: 'no such PDF:' },
])('rejects $argv before starting any work', async ({ argv, message }) => {
  vi.stubEnv('INIT_CWD', undefined);
  await expect(run(...argv.map((arg) => join(root, arg)))).rejects.toThrow('exit 2');
  expect(console.error).toHaveBeenCalledWith(expect.stringContaining(message));
  expect(pageCount).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
  expect(createDb).not.toHaveBeenCalled();
});

it('writes a new book, imports its checked sentences, and cleans up the images', async () => {
  expect(await run(...args, '--model', 'fake/reader')).toBe(0);
  expect(await json(join(bookDir, 'book.json'))).toMatchObject({
    slug: 'stories',
    titleAr: 'قصص',
    chapters: [{ file }],
  });
  expect(await json(join(bookDir, file))).toMatchObject({
    sentences: [{ text: first.text, page: '1', origin: 'reader p.1 l.1' }],
  });
  expect(await readFile(join(work, 'text/page-01.txt'), 'utf8')).toBe(`${first.text}\n`);
  expect(await report()).toMatchObject({
    model: 'fake/reader',
    output: 'stories/01.json',
    diff: null,
    usage: { cost: 0.03 },
    structure: { attempts: 1, sentences: 1 },
  });
  expect(importBook).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({
      slug: 'stories',
      sentences: [expect.objectContaining({ text: first.text })],
    }),
  );
  expect(end).toHaveBeenCalledOnce();
  expect(console.log).toHaveBeenCalledWith(
    expect.stringContaining('imported stories: 1 sentence(s), 1 new'),
  );
  const tmp = renderPage.mock.calls[0]?.[3];
  expect(tmp).toBeDefined();
  await expect(stat(String(tmp))).rejects.toMatchObject({ code: 'ENOENT' });
});

it('appends the chapter once, then reports the diff without duplicating the reference', async () => {
  const inline = { key: 'intro', titleAr: 'مقدمة', sentences: [{ text: 'كلام.' }] };
  const book = { format: 'tarkeeb-book/1', slug: 'stories', titleAr: 'قصص', chapters: [inline] };
  await writeFile(join(bookDir, 'book.json'), JSON.stringify(book));
  expect(await run(...args, '--no-import')).toBe(0);
  const expected = { ...book, chapters: [inline, { file }] };
  expect(await json(join(bookDir, 'book.json'))).toEqual(expected);
  expect(await run(...args, '--no-import')).toBe(0);
  expect(await json(join(bookDir, 'book.json'))).toEqual(expected);
  expect(await report()).toMatchObject({
    diff: { against: 'stories/01.json', same: 1, added: 0, removed: 0 },
    structure: { sentences: 2 },
  });
  expect(console.log).toHaveBeenCalledWith('not imported (--no-import)');
  expect(createDb).not.toHaveBeenCalled();
});

it('keeps scratch output separate, sends the available chapter settings, and compares to the original', async () => {
  const original = { key: '1', sentences: [{ text: 'نص آخر.' }] };
  const book = {
    format: 'tarkeeb-book/1',
    slug: 'stories',
    titleAr: 'قصص',
    names: { chapter: { one: 'story', many: 'stories' } },
    chapters: [{ file }, { file: 'missing.json' }, { key: 'intro' }],
  };
  await writeFile(join(bookDir, file), JSON.stringify(original));
  await writeFile(join(bookDir, 'book.json'), JSON.stringify(book));
  expect(await run(...args, '--scratch', '--no-import')).toBe(0);
  expect(await json(join(bookDir, file))).toEqual(original);
  expect(await json(join(bookDir, 'book.json'))).toEqual(book);
  expect(await json(join(work, 'book/book.json'))).toMatchObject({
    slug: 'stories-ai',
    chapters: [{ file }],
  });
  expect(await report()).toMatchObject({ diff: { removed: 1, added: 1, same: 0 } });
  const prompt = JSON.parse(String(fetch.mock.calls[2]?.[1]?.body)).messages[1].content[0].text;
  const thisChapter = { key: '1', num: null, titleAr: null };
  const settings = prompt.slice('Book settings: '.length, prompt.indexOf('\nChapter file:'));
  expect(JSON.parse(settings)).toEqual({
    slug: book.slug,
    names: book.names,
    titleAr: book.titleAr,
    chapters: [
      { file, ...thisChapter },
      { file: null, key: 'intro', num: null, titleAr: null },
    ],
    thisChapter,
  });
});

it('reuses page and structure caches, honors page ranges, and charges only new work', async () => {
  const options = [...args, '--scratch', '--no-import', '--concurrency', '0'];
  pageCount.mockResolvedValue(3);
  fetch.mockImplementation(async (_url, init) =>
    response(JSON.parse(String(init?.body)).seed ? reading : structure(first, first, first)),
  );
  expect(await run(...options)).toBe(0);
  expect(fetch).toHaveBeenCalledTimes(7);
  fetch.mockClear();
  renderPage.mockClear();
  expect(await run(...options)).toBe(0);
  expect(fetch).not.toHaveBeenCalled();
  expect(console.log).toHaveBeenCalledWith(
    expect.stringContaining('cost this run: $0.000 (this output in all: $0.070)'),
  );
  const path = join(work, 'structure.json');
  const cached = await json(path);
  delete cached.usage;
  await writeFile(path, JSON.stringify(cached));
  expect(await run(...options, '--pages', '0,1,3-5')).toBe(0);
  expect(renderPage.mock.calls.map(([, page, dpi]) => `${page}:${dpi}`).sort()).toEqual([
    '1:200',
    '1:300',
    '3:200',
    '3:300',
  ]);
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(console.log).toHaveBeenCalledWith(
    expect.stringContaining('cost this run: $0.040 (this output in all: $0.060)'),
  );
  fetch.mockClear();
  expect(await run(...options, '--fresh')).toBe(0);
  expect(fetch).toHaveBeenCalledTimes(7);
});

it('lists low confidence and undecided readings, blocks import, and permits an explicit override', async () => {
  const lines = [first, line('ثم سكت.'), line('ذهب.')];
  const verdict = { id: 'd1', choice: 'a', confidence: 'low', reason: 'blur', line: null };
  fetch
    .mockResolvedValueOnce(response({ printedPage: '١', lines }))
    .mockResolvedValueOnce(
      response({
        printedPage: '٧',
        lines: lines.slice(0, 2).map((l) => ({ ...l, role: 'heading' })),
      }),
    )
    .mockResolvedValueOnce(
      response({ verdicts: [verdict, { ...verdict, id: 'd2', confidence: 'high' }] }),
    )
    .mockResolvedValueOnce(response(structure(...lines)));
  const options = [...args, '--scratch'];
  expect(await run(...options)).toBe(3);
  expect(createDb).not.toHaveBeenCalled();
  expect(await report()).toMatchObject({
    pages: [{ linesA: 3, linesB: 2, disagreements: 3, lowConfidence: 2 }],
  });
  const review = await readFile(join(work, 'review.md'), 'utf8');
  expect(review).toContain('`line-count`');
  expect(review).toContain('d1: decided with low confidence');
  expect(review).toContain('d3: not decided');
  expect(review).not.toContain('d2: decided with low confidence');
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining('error p.1 unsure'));
  expect(await run(...options, '--force')).toBe(0);
  expect(importBook).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ slug: 'stories-ai' }),
  );
  expect(end).toHaveBeenCalledOnce();
});

it('shows a chapter-wide error without a spurious page number', async () => {
  reconcilePages.mockReturnValueOnce({
    printed: new Map(),
    flags: [{ page: null, level: 'error', code: 'pages', message: 'missing pages' }],
  });
  expect(await run(...args)).toBe(3);
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining('error pages: missing pages'));
  expect(createDb).not.toHaveBeenCalled();
});

it('uses three-digit file names for long PDFs and stops before structuring a blank scan', async () => {
  pageCount.mockResolvedValue(100);
  fetch.mockImplementation(async () => response({ printedPage: null, lines: [] }));
  expect(await run(...args)).toBe(1);
  expect(console.error).toHaveBeenCalledWith('no text was read from the PDF');
  expect(await json(join(work, 'transcribe/page-001.json'))).toMatchObject({
    pdfPage: 1,
    lines: [],
  });
  expect(await json(join(work, 'transcribe/page-100.json'))).toMatchObject({
    pdfPage: 100,
    lines: [],
  });
  expect(fetch).toHaveBeenCalledTimes(200);
  expect(createDb).not.toHaveBeenCalled();
});

it('leaves files to fix when the book fails format validation, even with --force', async () => {
  await writeFile(
    join(bookDir, 'book.json'),
    JSON.stringify({ slug: 'stories', format: 'unknown' }),
  );
  expect(await run(...args, '--force')).toBe(1);
  expect(console.error).toHaveBeenCalledWith(expect.stringContaining('problem(s)'));
  expect(console.error).toHaveBeenCalledWith(
    expect.stringContaining('does not pass the format check'),
  );
  expect(await json(join(bookDir, file))).toMatchObject({ key: '1' });
  expect(createDb).not.toHaveBeenCalled();
});

it('reports other read errors without disguising them as invalid books', async () => {
  readBook.mockRejectedValueOnce(new Error('unreadable'));
  expect(await run(...args)).toBe(1);
  expect(console.error).toHaveBeenCalledWith('unreadable');
  expect(createDb).not.toHaveBeenCalled();
});

it('treats formatting failures as nonfatal and closes the client on failed import', async () => {
  format.mockRejectedValue(new Error('not installed'));
  importBook.mockRejectedValueOnce(new Error('protected sentence'));
  expect(await run(...args)).toBe(1);
  expect(console.warn).toHaveBeenCalledWith('biome format failed: not installed');
  expect(console.error).toHaveBeenCalledWith('protected sentence');
  expect(end).toHaveBeenCalledOnce();
});
