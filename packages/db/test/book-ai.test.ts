import { assembleBook } from '@tarkeeb/core';
import { describe, expect, it, vi } from 'vitest';
import { countCheck, loopFlags, reconcilePages, textFlags } from '../src/book-ai/guards.ts';
import { chat, OpenRouterError, retryDelay } from '../src/book-ai/openrouter.ts';
import { PageReading, type ReadLineT, type StructureT } from '../src/book-ai/schemas.ts';
import {
  mergeCitations,
  type Para,
  paragraphs,
  placeSentences,
  splitDoubts,
  structureChapter,
} from '../src/book-ai/structure.ts';
import { markWordDiff, similarity, skeletonCount, toWesternDigits } from '../src/book-ai/text.ts';
import {
  alignLines,
  disputesOf,
  normalizeCitation,
  normalizeReading,
  type PageTranscript,
  resolve,
  transcribePage,
} from '../src/book-ai/transcribe.ts';
import { chapterJson, diffTexts, scratchBookJson, withChapter } from '../src/book-ai/write.ts';

const line = (text: string, more: Partial<ReadLineT> = {}): ReadLineT => ({
  text,
  role: 'body',
  number: null,
  citations: [],
  ...more,
});

describe('text helpers', () => {
  it('reads Arabic-Indic and Persian digits', () => {
    expect(toWesternDigits('١٢۳۴')).toBe('1234');
  });
  it('compares only letters, even if one or both lines are punctuation', () => {
    expect(similarity('؟', '.')).toBe(1);
    expect(similarity('؟', 'نعم')).toBe(0);
    expect(similarity('نعم', '.')).toBe(0);
  });
  it('marks insertions and deletions around the words the readings share', () => {
    expect(markWordDiff('قال أحمد اليوم', 'ثم قال أحمد')).toEqual({
      a: 'قال أحمد ⟦اليوم⟧',
      b: '⟦ثم⟧ قال أحمد',
    });
  });
  it('counts letters without the alef and hamza family, ignoring marks', () => {
    expect(skeletonCount('قَبْل أيّام')).toBe(skeletonCount('قبل ايام'));
    expect(skeletonCount('الأصنام')).toBe(skeletonCount('الصنام'));
  });
  it('cleans a reading: NFC, tatweel, spaces, digits of a heading number, citations', () => {
    const r = normalizeReading({
      printedPage: ' ٧ ',
      lines: [
        line('  بائعِ   الأصْنـام ', { role: 'heading', number: '١' }),
        line('﴿قَالُوا﴾', { citations: ['[الأنبياء: 59]'] }),
        line('   '),
      ],
    });
    expect(r.printedPage).toBe('٧');
    expect(r.lines).toHaveLength(2);
    expect(r.lines[0]?.text).toBe('بائعِ الأصْنام');
    expect(r.lines[0]?.number).toBe('1');
    expect(r.lines[1]?.citations).toEqual(['الأنبياء ٥٩']);
    expect(normalizeCitation('الشعراء: ٧٨-٨١')).toBe('الشعراء ٧٨–٨١');
  });
  it('diffs sentence lists', () => {
    const d = diffTexts(['أ', 'ب', 'ج'], ['أ', 'بب', 'ج', 'د']);
    expect(d).toMatchObject({ same: 2, removed: 1, added: 2 });
    expect(d.hunks).toEqual([
      { was: ['ب'], now: ['بب'] },
      { was: [], now: ['د'] },
    ]);
  });
});

describe('two readings', () => {
  const a = [
    line('كان في قرية رجل.'),
    line('وكان اسم هذا الرّجل آزر.'),
    line('وكان آزر يبيع الأصنام.'),
  ];
  const b = [line('كان في قرية رجل.'), line('وكان اسم هذا الرجل آزر.')];

  it('pairs alike lines and leaves a line one reading lacks unpaired', () => {
    const pairs = alignLines(a, b);
    expect(pairs).toHaveLength(3);
    expect(pairs[2]).toEqual({ a: a[2], b: null });
    const disputes = disputesOf(pairs);
    expect(disputes.map((d) => d.id)).toEqual(['d1', 'd2']);
    expect(disputes[0]?.after).toBe('كان في قرية رجل.');
  });

  it('keeps unmatched lines on either side of an agreement until adjudicated', () => {
    const common = line('قال أحمد.');
    const x = line('نعم');
    const y = line('بيت');
    const pairs = alignLines([x, common], [y, common, x]);
    expect(pairs).toEqual([
      { a: x, b: null },
      { a: null, b: y },
      { a: common, b: common },
      { a: null, b: x },
    ]);
    expect(resolve(pairs, disputesOf(pairs))).toEqual([x, y, common, x]);
  });

  it('reads both resolutions and sends only disagreements with their context for a third look', async () => {
    const common = line('قال أحمد.');
    const first = line('من هنا؟');
    const last = line('سكت.');
    const verdict = { id: 'd1', choice: 'a', line: null, confidence: 'high', reason: 'clear' };
    const answers = [
      { printedPage: ' ', lines: [common, { ...first, number: ' ' }] },
      { printedPage: '٧', lines: [common, line('مَن هنا؟'), last] },
      { verdicts: [verdict] },
    ];
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        choices: [{ message: { content: JSON.stringify(answers.shift()) } }],
        usage: {
          prompt_tokens: 2,
          completion_tokens: 3,
          completion_tokens_details: { reasoning_tokens: 1 },
        },
      }),
    );
    const result = await transcribePage(
      { apiKey: 'k', model: 'm', fetch },
      4,
      Buffer.from('a'),
      Buffer.from('b'),
    );
    const requests = fetch.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(
      requests.map((r) => [r.seed, r.reasoning.effort, r.messages[1].content[1].image_url.url]),
    ).toEqual([
      [1, 'low', 'data:image/png;base64,YQ=='],
      [2, 'low', 'data:image/png;base64,Yg=='],
      [undefined, 'high', 'data:image/png;base64,Yg=='],
    ]);
    const prompt = requests[2].messages[1].content[0].text;
    expect(JSON.parse(prompt.slice(prompt.indexOf('[')))).toEqual([
      { id: 'd1', after: common.text, a: first, b: line('مَن هنا؟') },
      { id: 'd2', after: common.text, a: null, b: last },
    ]);
    expect(result).toMatchObject({
      pdfPage: 4,
      printedPage: '٧',
      lines: [common, first, last],
      disputes: [{ verdict }, { verdict: null }],
      usage: { promptTokens: 6, completionTokens: 9, reasoningTokens: 3 },
    });
  });

  it('takes agreed lines and follows the verdicts on the rest', () => {
    const pairs = alignLines(a, b);
    const disputes = disputesOf(pairs);
    const verdict = (choice: 'a' | 'b' | 'other' | 'neither', l: ReadLineT | null = null) => ({
      id: '',
      choice,
      line: l,
      confidence: 'high' as const,
      reason: '',
    });
    (disputes[0] as (typeof disputes)[number]).verdict = verdict('b');
    (disputes[1] as (typeof disputes)[number]).verdict = verdict('neither');
    expect(resolve(pairs, disputes).map((l) => l.text)).toEqual([
      'كان في قرية رجل.',
      'وكان اسم هذا الرجل آزر.',
    ]);
    (disputes[0] as (typeof disputes)[number]).verdict = verdict(
      'other',
      line(' وكان  اسم هذا الرّجلُ آزر. '),
    );
    (disputes[1] as (typeof disputes)[number]).verdict = null; // undecided: kept, and flagged
    expect(resolve(pairs, disputes).map((l) => l.text)).toEqual([
      'كان في قرية رجل.',
      'وكان اسم هذا الرّجلُ آزر.',
      'وكان آزر يبيع الأصنام.',
    ]);
  });
});

describe('guards', () => {
  it('lets a doubled word through and catches a loop', () => {
    expect(loopFlags(1, [line('كان رجل مشهور مشهور جدّا.')])).toEqual([]);
    expect(loopFlags(1, [line('م م م م م')])[0]?.code).toBe('loop');
    expect(loopFlags(1, [line('قال لا أعرف قال لا أعرف قال لا أعرف')])[0]?.code).toBe('loop');
  });

  it('reports the page and line for runaway output and invalid text', () => {
    expect(loopFlags(4, [line('ك'.repeat(3000)), line('ك'.repeat(3001))])).toEqual([
      { page: 4, level: 'error', code: 'loop', message: 'line 2 is 3001 characters long' },
    ]);
    expect(textFlags(4, [line('نص'), line('123')])).toEqual([
      { page: 4, level: 'error', code: 'text:no-arabic', message: 'line 2: No Arabic letters' },
    ]);
  });

  it('compares letter counts with the text layer, and skips a page without one', () => {
    const lines = [line('وكان آزر يبيع الأصنام.')];
    expect(countCheck(1, lines, 'وكان آزر يـبـيـع الصنام.').flags).toEqual([]);
    expect(
      countCheck(1, lines, 'وكان آزر يبيع الأصنام. وكان آزر يعبد الأصنام.').flags[0]?.code,
    ).toBe('letter-count');
    expect(countCheck(1, lines, '').ratio).toBeNull();
  });

  it('agrees on a page offset and overrides a misread number', () => {
    const r = reconcilePages([
      { pdfPage: 1, printedPage: '٣' },
      { pdfPage: 2, printedPage: '٤' },
      { pdfPage: 3, printedPage: null },
      { pdfPage: 10, printedPage: '٢١' },
    ]);
    expect(r.offset).toBe(2);
    expect([...r.printed.values()]).toEqual(['3', '4', '5', '12']);
    expect(r.flags).toHaveLength(1);
  });
});

const page = (pdfPage: number, printedPage: string, lines: ReadLineT[]): PageTranscript => ({
  pdfPage,
  printedPage,
  a: { printedPage, lines },
  b: { printedPage, lines },
  disputes: [],
  lines,
  usage: { promptTokens: 0, completionTokens: 0, reasoningTokens: 0, cost: 0 },
});

describe('structure', () => {
  const pages = [
    page(1, '٣', [line('بائع الأصنام', { role: 'heading', number: '1' })]),
    page(2, '٤', [
      line('ولمّا غاب القمر قال إبراهيم: لا! هذا ليس ربّي.'),
      line('قال إبراهيم: ﴿هَٰذَا رَبِّي﴾ وسكت.', { citations: ['الأنعام ٧٨'] }),
      line('حاشية', { role: 'note' }),
      line('وكان إبراهيم يعرف أنّ الأصنام لا تسمع ولا'),
    ]),
    page(3, '٥', [line('تنطق.')]),
  ];
  const printed = new Map([
    [1, '3'],
    [2, '4'],
    [3, '5'],
  ]);
  const paras: Para[] = paragraphs(pages, printed);
  const s = (text: string, kind: 'heading' | 'text' = 'text') => ({ text, kind, note: null });
  const structure = (sentences: ReturnType<typeof s>[]): StructureT => ({
    book: { titleAr: null, authorAr: null },
    chapter: { key: '1', num: '1', titleAr: 'سيّدنا إبراهيم', titleLatin: 'Sayyiduna Ibrahim' },
    sections: [{ key: '1', num: '1.1', titleAr: 'x', sentences }],
    doubts: [],
  });
  const good = structure([
    s('بائع الأصنام', 'heading'),
    s('ولمّا غاب القمر قال إبراهيم: لا!'),
    s('هذا ليس ربّي.'),
    s('قال إبراهيم: ﴿هَٰذَا رَبِّي﴾ وسكت.'),
    s('وكان إبراهيم يعرف أنّ الأصنام لا تسمع ولا تنطق.'),
  ]);

  it('places a split that only splits: pages, origins, quotes, the heading as title', () => {
    const r = placeSentences(paras, good, 'google/gemini-4-argon');
    if (!r.ok) throw new Error(r.problem);
    const sec = r.sections[0];
    expect(sec?.titleAr).toBe('بائع الأصنام');
    expect(sec?.sentences.map((x) => [x.page, x.origin, x.quote])).toEqual([
      ['3', 'gemini-4-argon p.3 l.1', null],
      ['4', 'gemini-4-argon p.4 l.1 (1/2)', null],
      ['4', 'gemini-4-argon p.4 l.1 (2/2)', null],
      ['4', 'gemini-4-argon p.4 l.2', 'الأنعام ٧٨'],
      ['4–5', 'gemini-4-argon p.4 l.4 + p.5 l.1', null],
    ]);
    expect(splitDoubts(r.sections)).toEqual([
      'gemini-4-argon p.4 l.4 + p.5 l.1: one sentence joins paragraphs: “وكان إبراهيم يعرف أنّ الأصنام لا تسمع ولا تنطق.”',
    ]);
  });

  it('rejects an edited, a dropped and a missing piece of text', () => {
    const edited = structure([s('بائع الأصنام', 'heading'), s('ولما غاب القمر قال إبراهيم: لا!')]);
    const r1 = placeSentences(paras, edited, 'm');
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.problem).toContain('sentence 2');
    const short = structure([s('بائع الأصنام', 'heading')]);
    const r2 = placeSentences(paras, short, 'm');
    expect(!r2.ok && r2.problem).toContain('stop before the end');
    const noSpace = structure([s('بائع', 'heading'), s('الأصنا'), s('م')]);
    expect(placeSentences(paras, noSpace, 'm').ok).toBe(false);
  });

  it('assigns unmarked citations to the last piece and flags non-punctuation splits', () => {
    const input = paragraphs(
      [page(2, '٧', [line('قال ثم سكت.', { citations: ['مرجع', 'مرجع'] })])],
      new Map(),
    );
    const result = placeSentences(input, structure([s('قال'), s(' '), s('ثم سكت.')]), 'm');
    if (!result.ok) throw new Error(result.problem);
    const section = result.sections[0];
    if (!section) throw new Error('missing section');
    expect(section.sentences.map((x) => [x.origin, x.quote])).toEqual([
      ['m p.2 l.1 (1/2)', null],
      ['m p.2 l.1 (2/2)', 'مرجع'],
    ]);
    const manual = { ...s('هذا. وذاك.'), origin: 'manual', page: '2', quote: null };
    expect(splitDoubts([{ ...section, sentences: [...section.sentences, manual] }])).toEqual([
      'p.2 l.1: split as “قال” · “ثم سكت.”; a plain cut after . ؟ ! gives “قال ثم سكت.”',
    ]);
  });

  const input = {
    apiKey: 'k',
    model: 'm',
    settings: { slug: 'qisas' },
    chapterFile: '01.json',
    pdfName: 'story.pdf',
    paras,
  };
  const answer = (data: StructureT) =>
    Response.json({
      choices: [{ message: { content: JSON.stringify(data) } }],
      usage: { prompt_tokens: 5 },
    });

  it('requests a full correction for a truncated split and counts both attempts', async () => {
    const truncated = {
      ...good,
      sections: good.sections.map((sec) => ({ ...sec, sentences: sec.sentences.slice(0, -1) })),
    };
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(answer(truncated))
      .mockResolvedValueOnce(answer(good));
    const r = await structureChapter({ ...input, fetch });
    expect(r).toMatchObject({
      data: good,
      attempts: 2,
      usage: { promptTokens: 10 },
      placement: { ok: true },
    });
    const second = JSON.parse(String(fetch.mock.calls[1]?.[1]?.body)).messages[1].content[0].text;
    expect(second).toContain('the rest is missing from: …');
    expect(second).toContain('⟨here⟩ وكان إبراهيم');
    expect(second).toContain(JSON.stringify(truncated));
  });

  it('stops when a second proposed split also changes the text', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => answer(structure([s('تغيير')])));
    await expect(structureChapter({ ...input, fetch })).rejects.toThrow(
      /changed the text, twice; stopping.\nsentence 1/,
    );
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('merges verse citations into one reference', () => {
    expect(mergeCitations(['الشعراء ٧٨', 'الشعراء ٧٩', 'الشعراء ٨٠–٨١'])).toBe('الشعراء ٧٨–٨١');
    expect(mergeCitations(['مريم ٤٢', 'مريم ٤٤'])).toBe('مريم ٤٢، مريم ٤٤');
    expect(mergeCitations([])).toBeNull();
  });

  it('writes a chapter and book the importer accepts', () => {
    const r = placeSentences(paras, good, 'google/gemini-4-argon');
    if (!r.ok) throw new Error(r.problem);
    const chapter = chapterJson({
      dir: '/x',
      structure: good,
      sections: r.sections,
      chapterSentences: r.chapterSentences,
      pdfName: 'Qisas Story 1 Sayyiduna Ibrahim (AS).pdf',
    });
    const original = {
      format: 'tarkeeb-book/1',
      slug: 'qisas',
      titleAr: 'قصص النبيين',
      shortTitle: 'Qisas',
      provenance: { shortTitle: { from: 'a file name' } },
      chapters: [{ file: '01-ibrahim.json' }],
    };
    const book = scratchBookJson({
      original,
      dir: '/x',
      slug: 'qisas',
      file: '01-ibrahim.json',
      structure: good,
      source: 'AI',
      model: 'm',
    });
    expect(book).toMatchObject({ slug: 'qisas-ai', shortTitle: 'Qisas (AI)', order: 101 });
    const assembled = assembleBook(JSON.parse(JSON.stringify(book)), () => chapter);
    if (!assembled.ok) throw new Error(JSON.stringify(assembled.issues));
    expect(assembled.book.sentences.map((x) => x.reference)).toEqual([
      'p. 3',
      'p. 4',
      'p. 4',
      'p. 4 · الأنعام ٧٨',
      'p. 4–5',
    ]);
    expect(withChapter(original, '01-ibrahim.json')).toBeNull();
    expect(withChapter(original, '02-nuh.json')?.chapters).toEqual([
      { file: '01-ibrahim.json' },
      { file: '02-nuh.json' },
    ]);
  });
});

describe('the OpenRouter client', () => {
  const reply = (content: string, status = 200) =>
    new Response(
      JSON.stringify({
        provider: 'Google',
        choices: [{ message: { content }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.01 },
      }),
      { status },
    );
  const base = {
    apiKey: 'k',
    model: 'google/gemini-4-argon',
    name: 'page_reading',
    schema: PageReading,
    system: 'sys',
    content: [{ type: 'text' as const, text: 'hi' }],
    sleep: async () => {},
  };
  const ok = JSON.stringify({ printedPage: '٤', lines: [line('كان.')] });

  it('sends a strict schema and returns checked data', async () => {
    const bodies: Record<string, unknown>[] = [];
    const r = await chat({
      ...base,
      fetch: (async (_url: string, init: RequestInit) => {
        bodies.push(JSON.parse(init.body as string));
        return reply(ok);
      }) as typeof fetch,
    });
    expect(r.data.lines[0]?.text).toBe('كان.');
    expect(r.usage.cost).toBe(0.01);
    const format = bodies[0]?.response_format as {
      json_schema: { strict: boolean; schema: { additionalProperties: boolean } };
    };
    expect(format.json_schema.strict).toBe(true);
    expect(format.json_schema.schema.additionalProperties).toBe(false);
    expect(bodies[0]?.provider).toEqual({ require_parameters: true });
  });

  it('retries a 429, then asks once more after an answer that does not fit', async () => {
    const answers = [new Response('busy', { status: 429 }), reply('{"printedPage": 4}'), reply(ok)];
    const bodies: { messages: unknown[] }[] = [];
    const r = await chat({
      ...base,
      fetch: (async (_url: string, init: RequestInit) => {
        bodies.push(JSON.parse(init.body as string));
        return answers.shift() as Response;
      }) as typeof fetch,
    });
    expect(r.data.printedPage).toBe('٤');
    expect(r.usage.cost).toBeCloseTo(0.02);
    expect(bodies[2]?.messages).toHaveLength(4);
  });

  it('waits out a rate limit until the reset time OpenRouter reports', () => {
    const body = JSON.stringify({
      error: { code: 429, metadata: { headers: { 'X-RateLimit-Reset': '1012000' } } },
    });
    expect(retryDelay(0, null, body, 1_000_000)).toBe(12_500);
    expect(retryDelay(0, new Response('', { headers: { 'retry-after': '3' } }), '')).toBe(3_500);
    expect(retryDelay(9, null, '')).toBe(70_000);
  });

  it('uses the retry timer for transient HTTP errors and preserves the final status', async () => {
    vi.useFakeTimers();
    try {
      const fetch = vi.fn<typeof globalThis.fetch>(
        async () => new Response('down', { status: 503 }),
      );
      const failure = expect(chat({ ...base, fetch, sleep: undefined })).rejects.toMatchObject({
        status: 503,
        message: 'OpenRouter 503: down',
      });
      await vi.advanceTimersByTimeAsync(34_999);
      expect(fetch).toHaveBeenCalledTimes(3);
      await vi.advanceTimersByTimeAsync(1);
      await failure;
      expect(fetch).toHaveBeenCalledTimes(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it('still reports a non-transient status when the body cannot be read', async () => {
    const response = new Response('denied', { status: 403 });
    await response.text();
    await expect(chat({ ...base, fetch: async () => response })).rejects.toMatchObject({
      status: 403,
      message: 'OpenRouter 403: ',
    });
  });

  it('retries a rate limit inside a successful HTTP response and repairs a missing answer', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ error: { code: 429 } }))
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: ok } }] }));
    const sleep = vi.fn(async () => {});
    const r = await chat({ ...base, fetch, sleep });
    expect(sleep).toHaveBeenCalledWith(5000);
    expect(r.provider).toBeNull();
    expect(r.usage.cost).toBe(0);
    expect(r.data.printedPage).toBe('٤');
    expect(
      JSON.parse(String(fetch.mock.calls[2]?.[1]?.body)).messages[3].content[0].text,
    ).toContain('finish_reason ?');
  });

  it.each([
    { error: {}, status: null, message: 'unknown', attempts: 1 },
    { error: { code: 502, message: 'offline' }, status: 502, message: 'offline', attempts: 4 },
    { error: { code: 429, message: 'busy' }, status: 429, message: 'busy', attempts: 9 },
  ])('bounds provider retries for $message', async ({ error, status, message, attempts }) => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ error }));
    await expect(chat({ ...base, fetch })).rejects.toMatchObject({
      status,
      message: `OpenRouter error: ${message}`,
    });
    expect(fetch).toHaveBeenCalledTimes(attempts);
  });

  it('gives up after a second answer that does not fit', async () => {
    await expect(
      chat({ ...base, fetch: (async () => reply('nope')) as unknown as typeof fetch }),
    ).rejects.toBeInstanceOf(OpenRouterError);
  });
});
