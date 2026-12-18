import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleBook, BOOK_FORMAT, CHAPTER_FORMAT } from '../src/books/index.ts';
import {
  type BookContents,
  bodyOf,
  bookMeta,
  capitalise,
  locate,
  where,
} from '../src/books/outline.ts';

const book = (extra: Record<string, unknown>) => ({
  format: BOOK_FORMAT,
  slug: 'story',
  title: 'A Story Book',
  shortTitle: 'Story',
  names: { chapter: { one: 'story', many: 'stories' }, section: { one: 'part', many: 'parts' } },
  ...extra,
});

const s = (text: string, more: Record<string, unknown> = {}) => ({ text, ...more });

describe('assembleBook', () => {
  it('numbers sentences in reading order and records each group’s span', () => {
    const r = assembleBook(
      book({
        chapters: [
          {
            key: '1',
            num: '1',
            title: 'One',
            titleAr: 'الأولى',
            sections: [
              { key: 'title', title: 'Title page', sentences: [s('قصة')] },
              {
                key: '1',
                num: '1.1',
                titleAr: 'بائع الأصنام',
                sentences: [s('بائع الأصنام', { kind: 'heading', page: '4' }), s('كان رجل.')],
              },
            ],
          },
          { file: 'two.json' },
        ],
      }),
      (file) => {
        expect(file).toBe('two.json');
        return {
          format: CHAPTER_FORMAT,
          key: '2',
          num: '2',
          title: 'Two',
          sentences: [s('ذهب.', { page: '8–9', quote: 'الأنبياء ٥٩' })],
        };
      },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.book.sentences.map((x) => [x.position, x.text, x.reference, x.kind])).toEqual([
      [1, 'قصة', null, 'text'],
      [2, 'بائع الأصنام', 'p. 4', 'heading'],
      [3, 'كان رجل.', null, 'text'],
      [4, 'ذهب.', 'p. 8–9 · الأنبياء ٥٩', 'text'],
    ]);
    const [one, two] = r.book.contents.chapters;
    expect(one).toMatchObject({ key: '1', from: 1, to: 3, titleAr: 'الأولى' });
    expect(one?.sections.map((x) => [x.key, x.num, x.title, x.from, x.to])).toEqual([
      ['title', null, 'Title page', 1, 1],
      ['1', '1.1', null, 2, 3],
    ]);
    expect(two).toMatchObject({ key: '2', from: 4, to: 4, sections: [] });
    expect(r.book.contents.total).toBe(4);
    expect(r.book.sortOrder).toBe(100);
    expect(r.book.shortTitle).toBe('Story');
  });

  it('uses the slug for a short title and respects an explicitly cleared reference', () => {
    expect(
      assembleBook({
        format: BOOK_FORMAT,
        slug: 'qisas',
        titleAr: 'قصص',
        sentences: [s('ذهب', { page: '4', reference: '' })],
      }),
    ).toMatchObject({
      ok: true,
      book: { shortTitle: 'qisas', sentences: [{ reference: null }] },
    });
  });

  it('reports unusable legacy identifiers without guessing a slug', () => {
    expect(assembleBook({ slug: 4, title: 'Old', sentences: [{ text: 'ذهب' }] })).toMatchObject({
      ok: false,
      slug: null,
      issues: [{ path: 'slug' }, { path: 'sentences › 0 › position' }],
    });
  });

  it('collects both read and validation errors under the offending chapter files', () => {
    const result = assembleBook(
      book({ chapters: [{ file: 'lost.json' }, { file: 'bad.json' }] }),
      (file) => {
        if (file === 'lost.json') throw new Error('not found');
        return { format: CHAPTER_FORMAT, key: 'two', sentences: [s('')] };
      },
    );
    expect(result).toMatchObject({
      ok: false,
      slug: 'story',
      issues: [
        { path: 'story › lost.json', message: 'cannot read: not found' },
        { path: 'story › bad.json › sentences › 0 › text' },
      ],
    });
  });

  it('checks the book shape and titles, and reports duplicate section keys within a chapter', () => {
    const result = assembleBook(
      book({
        title: undefined,
        sentences: [s('ذهب')],
        chapters: [
          {
            key: 'one',
            title: 'One',
            sections: [
              { key: 'a', title: 'A', sentences: [s('ذهب')] },
              { key: 'a', num: '2', sentences: [s('قال')] },
            ],
          },
        ],
      }),
    );
    expect(result).toEqual({
      ok: false,
      slug: 'story',
      issues: [
        { path: 'story', message: 'a book has either chapters or sentences, not both' },
        { path: 'story', message: 'a book needs a title or titleAr' },
        { path: 'story › story one › part 2', message: 'section key "a" repeats' },
        { path: 'story › story one › part 2', message: 'a section needs a title or titleAr' },
      ],
    });
  });

  it('reads the old flat shape, keeping its references and starting analyses', () => {
    const r = assembleBook({
      slug: 'old',
      title: 'Old',
      sentences: [
        { position: 1, text: 'زيد قام', reference: 'ex02', analysis: 'ex02.json' },
        { position: 2, text: 'ذهب', reference: null },
      ],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.book.sentences).toEqual([
      { position: 1, text: 'زيد قام', reference: 'ex02', kind: 'text', analysis: 'ex02.json' },
      { position: 2, text: 'ذهب', reference: null, kind: 'text' },
    ]);
    expect(r.book.contents.chapters).toEqual([]);
  });

  it('reports every problem with a path, and imports nothing', () => {
    const r = assembleBook(
      book({
        chapters: [
          {
            key: '1',
            num: '1',
            title: 'One',
            sections: [{ key: 'a', num: '1.1', title: 'A', sentences: [s(' قال'), s('الصنام')] }],
            sentences: [s('ذهب')],
          },
          { key: '1', title: 'Again', sentences: [s('abc')] },
          { key: '3', num: '3', sentences: [s('ذهب')] },
        ],
      }),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const paths = r.issues.map((i) => `${i.path}: ${i.message}`);
    expect(
      paths.some((p) => p.startsWith('story › story 1 › part 1.1 › sentence 1: leading')),
    ).toBe(true);
    expect(paths.some((p) => p.includes('part 1.1 › sentence 2: Looks like PDF'))).toBe(true);
    expect(paths.some((p) => p.includes('either sections or sentences'))).toBe(true);
    expect(paths.some((p) => p.includes('chapter key "1" repeats'))).toBe(true);
    expect(paths.some((p) => p.includes('No Arabic letters'))).toBe(true);
    expect(paths.some((p) => p.includes('story 3: a chapter needs a title or titleAr'))).toBe(true);
  });

  it('takes transliterations with where they came from, and only for fields that are set', () => {
    const from = { from: "the source PDF's file name", checked: false };
    const good = assembleBook(
      book({
        titleAr: 'قصص',
        titleLatin: 'Qiṣaṣ',
        provenance: { titleLatin: from, shortTitle: from },
        sentences: [s('ذهب')],
      }),
    );
    expect(good.ok).toBe(true);
    const bad = assembleBook(
      book({
        chapters: [
          {
            key: '1',
            titleAr: 'الأول',
            provenance: { titleLatin: from },
            sentences: [s('ذهب')],
          },
        ],
      }),
    );
    expect(bad.ok).toBe(false);
    if (!bad.ok)
      expect(bad.issues[0]?.message).toBe('provenance names "titleLatin", which is not set here');
  });

  it('rejects unknown fields, a legacy file out of order and a chapter file with no folder', () => {
    const extra = assembleBook(book({ sentences: [s('ذهب', { colour: 'red' })] }));
    expect(extra.ok).toBe(false);
    const legacy = assembleBook({
      slug: 'old',
      title: 'Old',
      sentences: [{ position: 2, text: 'ذهب' }],
    });
    expect(legacy.ok).toBe(false);
    const noReader = assembleBook(book({ chapters: [{ file: 'one.json' }] }));
    expect(noReader.ok).toBe(false);
  });
});

const contents: BookContents = {
  names: {
    chapter: { one: 'story', many: 'stories' },
    section: { one: 'part', many: 'parts' },
    sentence: { one: 'sentence', many: 'sentences' },
  },
  total: 120,
  chapters: [
    {
      key: '1',
      num: '1',
      title: 'One',
      titleAr: null,
      from: 1,
      to: 15,
      sections: [
        { key: 'title', num: null, title: 'Title page', titleAr: null, from: 1, to: 2 },
        { key: '1', num: '1.1', title: null, titleAr: 'بائع الأصنام', from: 3, to: 15 },
      ],
    },
    { key: '2', num: '2', title: 'Long', titleAr: null, from: 16, to: 120, sections: [] },
  ],
};
const qisas = { shortTitle: 'Qisas', title: null, contents };

describe('where', () => {
  it('names a sentence by its section, numbered within it; no English title, no name', () => {
    const w = where(qisas, 5);
    expect(w.label).toBe('Qisas 1.1');
    expect(w.line).toBe('Sentence 3 of 13');
    expect(w.title).toBe('Sentence 3');
    expect(w.phrase).toBe('Story 1: One › Part 1.1');
  });
  it('falls back to the chapter number for a section with none', () => {
    const w = where(qisas, 2);
    expect(w.label).toBe('Qisas 1: Title page');
    expect(w.phrase).toBe('Story 1: One › Title page');
    expect(w.line).toBe('Sentence 2 of 2');
    const bare = where(
      {
        ...qisas,
        contents: {
          ...contents,
          chapters: contents.chapters.map((c) => ({
            ...c,
            sections: c.sections.map((x) => ({ ...x, title: null })),
          })),
        },
      },
      2,
    );
    expect([bare.label, bare.phrase]).toEqual(['Qisas 1', 'Story 1: One']);
    // No English titles anywhere: the place is named by numbers, else by the short title.
    const none = {
      ...qisas,
      contents: {
        ...contents,
        chapters: contents.chapters.map((c) => ({
          ...c,
          title: null,
          sections: c.sections.map((x) => ({ ...x, title: null })),
        })),
      },
    };
    expect([where(none, 5).label, where(none, 5).phrase]).toEqual([
      'Qisas 1.1',
      'Story 1 › Part 1.1',
    ]);
    expect(where({ ...none, contents: null }, 1, 3).phrase).toBe('Qisas');
  });
  it('uses the chapter when it has no sections, and the book when it has no chapters', () => {
    expect(where(qisas, 20).line).toBe('Sentence 5 of 105');
    expect(where(qisas, 20).label).toBe('Qisas 2: Long');
    const flat = where(
      { shortTitle: 'Practice', title: 'Practice sentences', contents: null },
      1,
      3,
    );
    expect([flat.label, flat.line, flat.phrase]).toEqual([
      'Practice',
      'Sentence 1 of 3',
      'Practice sentences',
    ]);
  });
  it('uses the book name for unnumbered Arabic-only chapters and the position for unknown totals', () => {
    const chapter = {
      key: 'a',
      titleAr: 'قصص',
      title: null,
      num: null,
      from: 1,
      to: 2,
      sections: [],
    };
    const book = { ...qisas, contents: { ...contents, total: 2, chapters: [chapter] } };
    expect(where(book, 2).phrase).toBe('Qisas');
    expect(where({ ...book, title: 'Stories' }, 2).phrase).toBe('Stories');
    expect(where({ ...book, contents: null }, 7).line).toBe('Sentence 7 of 7');
  });
  it('locates positions', () => {
    expect(locate(contents, 3).section?.key).toBe('1');
    expect(locate(contents, 121).chapter).toBeNull();
  });
});

describe('contents helpers', () => {
  it('lists sections, runs of 20 past 60 sentences, else squares', () => {
    expect(bodyOf(contents.chapters[0] as never, contents.names).kind).toBe('sections');
    const long = bodyOf(contents.chapters[1] as never, contents.names);
    expect(long.kind).toBe('runs');
    if (long.kind === 'runs') {
      expect(long.groups.map((g) => [g.num, g.from, g.to])).toEqual([
        ['1–20', 16, 35],
        ['21–40', 36, 55],
        ['41–60', 56, 75],
        ['61–80', 76, 95],
        ['81–100', 96, 115],
        ['101–105', 116, 120],
      ]);
      expect(long.groups[0]?.title).toBe('Sentences 1–20');
    }
    expect(bodyOf({ from: 1, to: 60 }, contents.names)).toEqual({
      kind: 'squares',
      from: 1,
      to: 60,
    });
  });
  it('leaves an empty heading empty', () => {
    expect(capitalise('')).toBe('');
  });
  it('describes a book', () => {
    expect(bookMeta(contents, 120)).toBe('2 stories · 120 sentences');
    expect(bookMeta(null, 1)).toBe('1 sentence');
  });
});

describe('book JSON Schemas', () => {
  it('are up to date (npm run book-schema)', () => {
    const script = fileURLToPath(new URL('../scripts/book-schema.ts', import.meta.url));
    expect(() =>
      execFileSync(process.execPath, [script, '--check'], { stdio: 'pipe' }),
    ).not.toThrow();
  });
});

describe('the seeded books', () => {
  const dir = fileURLToPath(new URL('../../../data/books/', import.meta.url));
  const read = (p: string) => JSON.parse(readFileSync(join(dir, p), 'utf8'));
  it('Qiṣaṣ assembles from its story files', () => {
    const r = assembleBook(read('qisas/book.json'), (f) => read(join('qisas', f)));
    if (!r.ok) throw new Error(r.issues.map((i) => `${i.path}: ${i.message}`).join('\n'));
    const story = r.book.contents.chapters[0];
    expect(story?.sections).toHaveLength(17);
    expect(story?.sections[1]?.titleAr).toBe('بائِع الأَصْنام');
    // English titles are left blank until a person writes them (user, 2026-11-27).
    expect(r.book.title).toBeNull();
    expect(r.book.titleAr).toBe('قصص النبيين');
    // Transliterations are kept apart from (English) titles, each saying where it came from.
    const file = read('qisas/book.json');
    expect(file.titleLatin).toBe('Qiṣaṣ an-Nabiyyīn');
    expect(Object.keys(file.provenance).sort()).toEqual(['author', 'shortTitle', 'titleLatin']);
    expect(read('qisas/01-ibrahim.json').titleLatin).toBe('Sayyiduna Ibrahim');
    expect(story?.title).toBeNull();
    expect(story?.sections.every((x) => x.title === null)).toBe(true);
    // The title page's two lines, then every part's heading as its first sentence.
    const headings = r.book.sentences.filter((x) => x.kind === 'heading').map((x) => x.position);
    expect(headings).toEqual([1, 2, ...(story?.sections.slice(1).map((x) => x.from) ?? [])]);
    // One sentence per entry: the AI pipeline's 186 paragraphs, split into 208 sentences.
    expect(r.book.sentences).toHaveLength(208);
  });
});
