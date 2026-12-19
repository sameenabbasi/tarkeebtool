import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { noUsage } from '../src/book-ai/openrouter.ts';
import type { ReadLineT, StructureT } from '../src/book-ai/schemas.ts';
import type { PlacedSection } from '../src/book-ai/structure.ts';
import type { Dispute, PageTranscript } from '../src/book-ai/transcribe.ts';
import {
  aiSource,
  chapterJson,
  chapterTexts,
  diffTexts,
  json,
  newBookJson,
  readJson,
  repoRoot,
  reviewMarkdown,
  scratchBookJson,
  withChapter,
} from '../src/book-ai/write.ts';

const structure: StructureT = {
  book: { titleAr: null, authorAr: null },
  chapter: { key: '1', titleAr: 'القمر', num: null, titleLatin: null },
  sections: [],
  doubts: [],
};
const dir = join(repoRoot, 'data/books/stories');
const pdfName = 'Al-Qamar.pdf';
const model = 'reader';
const file = '01.json';

it('distinguishes a missing file from malformed JSON and round-trips Arabic text', async ({
  onTestFinished,
}) => {
  const temp = await mkdtemp(join(tmpdir(), 'book-ai-'));
  onTestFinished(() => rm(temp, { recursive: true, force: true }));
  const path = join(temp, file);
  expect(await readJson(path)).toBeNull();
  await writeFile(path, '{');
  await expect(readJson(path)).rejects.toThrow(SyntaxError);
  const text = json({ titleAr: 'القمر' });
  expect(text).toBe('{\n  "titleAr": "القمر"\n}\n');
  await writeFile(path, text);
  expect(await readJson(path)).toEqual({ titleAr: 'القمر' });
});

describe('chapter files', () => {
  const section: PlacedSection = {
    key: 'text',
    num: null,
    titleAr: 'القمر',
    sentences: [
      {
        text: 'طلع القمر.',
        kind: 'text',
        page: '5',
        origin: 'reader p.5 l.1',
        quote: null,
        note: 'Check punctuation',
      },
    ],
  };
  const input = { dir, structure, sections: [section], chapterSentences: true, pdfName };

  it('writes unsectioned text with its editorial note but without guessed labels', () => {
    const chapter = chapterJson(input);
    expect(chapter).toStrictEqual({
      $schema: '../../../docs/book-format/chapter.schema.json',
      format: 'tarkeeb-chapter/1',
      key: '1',
      titleAr: 'القمر',
      sentences: [
        { text: 'طلع القمر.', page: '5', origin: 'reader p.5 l.1', note: 'Check punctuation' },
      ],
    });
    expect(chapterTexts(chapter)).toEqual(['طلع القمر.']);
    expect(chapterJson({ ...input, sections: [] }).sentences).toEqual([]);
  });

  it('keeps unnumbered sections and attributes a transliteration to the PDF file name', () => {
    const chapter = chapterJson({
      ...input,
      chapterSentences: false,
      structure: {
        ...structure,
        chapter: { ...structure.chapter, num: '1', titleLatin: 'Al-Qamar' },
      },
      sections: [{ ...section, key: 'title' }],
    });
    expect(chapter).toMatchObject({
      num: '1',
      titleLatin: 'Al-Qamar',
      provenance: {
        titleLatin: { from: "The source PDF's file name: Al-Qamar.pdf", checked: false },
      },
      sections: [{ key: 'title', titleAr: 'القمر' }],
    });
    expect(chapter).not.toHaveProperty('sections.0.num');
    expect(chapterTexts(chapter)).toEqual(['طلع القمر.']);
  });

  it('collects comparison text in reading order even from a partial previous chapter', () => {
    expect(chapterTexts(null)).toEqual([]);
    expect(
      chapterTexts({
        sentences: [{ text: 'القمر' }],
        sections: [
          { sentences: [{ text: 'طلع القمر.' }] },
          { key: '2' },
          { sentences: [{ text: 'ثم غاب.' }] },
        ],
      }),
    ).toEqual(['القمر', 'طلع القمر.', 'ثم غاب.']);
  });
});

describe('book manifests', () => {
  const source = aiSource(pdfName, model, 'review.md');
  const input = { dir, slug: 'stories', file, structure, source, model };

  it('marks both names read from the title page as unchecked and points to the review', () => {
    const book = { titleAr: 'قصص', authorAr: 'خالد' };
    const from = { from: 'The title page, read by reader', checked: false };
    expect(newBookJson({ ...input, structure: { ...structure, book } })).toStrictEqual({
      $schema: '../../../docs/book-format/book.schema.json',
      format: 'tarkeeb-book/1',
      slug: 'stories',
      ...book,
      source,
      license: null,
      provenance: { titleAr: from, authorAr: from },
      chapters: [{ file }],
    });
    expect(source).toContain('AI-transcribed from Al-Qamar.pdf by reader');
    expect(source).toContain('Not proofread by a person; see review.md.');
  });

  it('creates a new scratch book without inventing missing title page information', () => {
    const book = scratchBookJson({ ...input, original: null });
    expect(book).toMatchObject({ slug: 'stories-ai', titleAr: null, source, chapters: [{ file }] });
    expect(book).not.toHaveProperty('authorAr');
    expect(book).not.toHaveProperty('provenance');
  });

  it('isolates the scratch chapter and drops only the provenance of the replaced short title', () => {
    const titleLatin = { from: 'cover', checked: true };
    const original = {
      shortTitle: 'Stories',
      titleLatin: 'Qisas',
      order: 4,
      provenance: { shortTitle: { from: 'editor' }, titleLatin },
      chapters: [{ file: 'old.json' }],
    };
    const scratch = scratchBookJson({ ...input, original });
    expect(scratch).toMatchObject({
      shortTitle: 'Stories (AI)',
      order: 5,
      source,
      chapters: [{ file }],
    });
    expect(scratch.provenance).toStrictEqual({ titleLatin });
    expect(original.provenance.shortTitle).toEqual({ from: 'editor' });
    expect(original.chapters).toEqual([{ file: 'old.json' }]);
  });

  it('uses the transliteration, then the slug, when a scratch book needs a short title', () => {
    const latin = scratchBookJson({ ...input, original: { titleLatin: 'Qisas' } });
    expect(latin.shortTitle).toBe('Qisas (AI)');
    expect(scratchBookJson({ ...input, original: {} }).shortTitle).toBe('stories (AI)');
  });

  it('starts a chapter list but refuses to mix it with direct sentences', () => {
    expect(withChapter({ slug: 'stories' }, file)).toEqual({
      slug: 'stories',
      chapters: [{ file }],
    });
    expect(() => withChapter({ sentences: [] }, file)).toThrow('holds sentences directly');
  });
});

describe('reviewMarkdown', () => {
  const line = (text: string): ReadLineT => ({ text, role: 'body', number: null, citations: [] });
  const page = (pdfPage: number, disputes: Dispute[]): PageTranscript => ({
    pdfPage,
    printedPage: null,
    disputes,
    lines: [],
    usage: noUsage(),
    a: { printedPage: null, lines: [] },
    b: { printedPage: null, lines: [] },
  });
  const review = {
    chapterFile: file,
    pdfName,
    model,
    pages: [page(1, [])],
    printed: new Map([[2, '5']]),
    flags: [],
    doubts: [],
    splitDoubts: [],
    diff: null,
  };

  it('reports clean checks and no disputes or splits without empty page or comparison headings', () => {
    const text = reviewMarkdown(review);
    expect(text).toContain('## Checks\n\nAll passed.');
    expect(text).toContain('## Disagreements between the two readings\n\nNone.');
    expect(text).toContain('## Sentence splits to glance at\n\nNone.');
    expect(text).not.toContain('### Page');
    expect(text).not.toContain('## Against');
  });

  it('locates failed checks and separates model doubts from automatic split warnings', () => {
    const text = reviewMarkdown({
      ...review,
      flags: [
        { level: 'error', page: 2, code: 'loop', message: 'Repeated line' },
        { level: 'warning', page: null, code: 'offset', message: 'Unknown offset' },
      ],
      doubts: ['Check the heading'],
      splitDoubts: ['p.5: joined paragraphs'],
    });
    expect(text).toContain('1 errors, 1 warnings');
    expect(text).toContain('**error** (PDF page 2) `loop`: Repeated line');
    expect(text).toContain('**warning** `offset`: Unknown offset');
    expect(text).not.toContain('All passed.');
    expect(text).toContain('- model: Check the heading\n- p.5: joined paragraphs');
  });

  it('shows both readings, missing lines and verdicts with the page and confidence', () => {
    const text = reviewMarkdown({
      ...review,
      pages: [
        page(2, [
          {
            id: 'd1',
            after: null,
            a: { ...line('القمر'), role: 'heading', number: '1' },
            b: null,
            verdict: null,
          },
          {
            id: 'd2',
            after: 'كان الليل.',
            a: line('طلع القمر.'),
            b: line('طلع الفجر.'),
            verdict: {
              id: 'd2',
              choice: 'other',
              line: line('طلع البدر.'),
              confidence: 'low',
              reason: 'Faint print',
            },
          },
        ]),
        page(3, [
          {
            id: 'd1',
            after: null,
            a: null,
            b: { ...line('﴿قَالُوا﴾'), citations: ['الأنبياء ٥٩'] },
            verdict: { id: 'd1', choice: 'b', line: null, confidence: 'high', reason: 'Visible' },
          },
        ]),
      ],
    });
    expect(text).toContain('3 disagreements, 2 of them low-confidence or undecided');
    expect(text).toContain('### Page 5 (PDF page 2)');
    expect(text).toContain('**d1**, after —\n  - A: “القمر” _(heading; number 1)_\n  - B: —');
    expect(text).toContain('**undecided**: kept A, or B where A has no line');
    expect(text).toContain(
      '**d2**, after “كان الليل.”\n  - A: “طلع ⟦القمر.⟧”\n  - B: “طلع ⟦الفجر.⟧”',
    );
    expect(text).toContain('**other** “طلع البدر.” (**low confidence**): Faint print');
    expect(text).toContain('### Page ? (PDF page 3)');
    expect(text).toContain('A: —\n  - B: “﴿قَالُوا﴾” _(body; الأنبياء ٥٩)_');
    expect(text).toContain('**b** (high confidence): Visible');
  });

  it('marks changed words in replacements but shows a sentence split as whole lines', () => {
    const diff = diffTexts(
      ['طلع القمر.', 'ثم غاب.', 'جاء زيد. نام.'],
      ['طلع البدر.', 'ثم غاب.', 'جاء زيد.', 'نام.'],
    );
    const text = reviewMarkdown({ ...review, diff: { against: 'old.json', diff } });
    expect(text).toContain('## Against `old.json`');
    expect(text).toContain('1 sentences the same, 2 only in `old.json`, 3 only in the new text.');
    expect(text).toContain('was: “طلع ⟦القمر.⟧”<br>now: “طلع ⟦البدر.⟧”');
    expect(text).toContain('was: “جاء زيد. نام.”<br>now: “جاء زيد.”<br>now: “نام.”');
  });
});
