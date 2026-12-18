/**
 * The AI book pipeline: a PDF the maintainer supplies → a chapter file in the book format → the
 * database. See docs/book-format.md, "Making a chapter with the AI pipeline".
 *
 *   npm run books:ai -- <pdf> data/books/<slug>/<NN-name>.json [options]
 *
 *   --scratch       leave data/books alone: write a scratch book <slug>-ai under data/ai/ and
 *                   import that, to compare with the book as it is
 *   --model <id>    OpenRouter model (default google/gemini-4-argon)
 *   --pages 5,7-9   read these PDF pages again (the others come from the cache)
 *   --fresh         read every page again, and structure again
 *   --no-import     stop after writing and checking the files
 *   --force         import even when a check failed (see review.md)
 *
 * Each page is read twice from its image (never from the PDF's text layer), the lines the readings
 * disagree on are decided by a third look, and the model then splits the text into sections and
 * sentences; a program checks that it only split. Working files, kept to review and rerun:
 * data/ai/<slug>/<name>/.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { countCheck, type Flag, loopFlags, reconcilePages, textFlags } from './book-ai/guards.ts';
import { addUsage, noUsage, type Usage } from './book-ai/openrouter.ts';
import { pageCount, renderPage, textLayer } from './book-ai/render.ts';
import type { StructureT } from './book-ai/schemas.ts';
import {
  type Para,
  type PlacedSection,
  paragraphs,
  placeSentences,
  STRUCTURE_PROMPT,
  splitDoubts,
  structureChapter,
} from './book-ai/structure.ts';
import {
  ADJUDICATE_PROMPT,
  type PageTranscript,
  TRANSCRIBE_PROMPT,
  transcribePage,
} from './book-ai/transcribe.ts';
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
} from './book-ai/write.ts';
import { BookIssues, importBook, readBook } from './books.ts';
import { createDb } from './client.ts';
import { openRouterKey } from './env.ts';

const USAGE =
  'usage: npm run books:ai -- <pdf> data/books/<slug>/<NN-name>.json [--scratch] [--model <id>] [--pages 5,7-9] [--fresh] [--no-import] [--force]';

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    scratch: { type: 'boolean', default: false },
    model: { type: 'string', default: 'google/gemini-4-argon' },
    pages: { type: 'string' },
    fresh: { type: 'boolean', default: false },
    'no-import': { type: 'boolean', default: false },
    force: { type: 'boolean', default: false },
    concurrency: { type: 'string', default: '2' },
  },
});
if (positionals.length !== 2) {
  console.error(USAGE);
  process.exit(2);
}
const cwd = process.env.INIT_CWD ?? '.';
const pdf = resolve(cwd, positionals[0] as string);
const target = resolve(cwd, positionals[1] as string);
const file = basename(target);
const bookDir = dirname(target);
const slug = basename(bookDir);
const stem = file.replace(/\.json$/, '');
if (!/^[^/\\]+\.json$/.test(file) || file === 'book.json' || !/^[a-z0-9-]+$/.test(slug)) {
  console.error(
    `${USAGE}\nThe target is a chapter file in a book folder, e.g. data/books/qisas/02-nuh.json`,
  );
  process.exit(2);
}
if (!(await stat(pdf).catch(() => null))) {
  console.error(`no such PDF: ${pdf}`);
  process.exit(2);
}
const model = opt.model as string;
const pdfName = basename(pdf);
const apiKey = openRouterKey();
const work = join(repoRoot, 'data/ai', slug, stem);
const rel = (p: string) => relative(repoRoot, p);
await mkdir(join(work, 'transcribe'), { recursive: true });
await mkdir(join(work, 'text'), { recursive: true });

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12);
const prompts = {
  transcribe: sha(TRANSCRIBE_PROMPT),
  adjudicate: sha(ADJUDICATE_PROMPT),
  structure: sha(STRUCTURE_PROMPT),
};

function parsePages(spec: string | undefined, n: number): Set<number> {
  const out = new Set<number>();
  for (const part of (spec ?? '').split(',').filter(Boolean)) {
    const [start, end] = part.split('-');
    const a = Number(start);
    const b = Number(end ?? start);
    for (let p = a; p <= b && p <= n; p++) if (p >= 1) out.add(p);
  }
  return out;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i] as T);
      }
    }),
  );
  return out;
}

const dollars = (u: Usage) => `$${u.cost.toFixed(3)}`;

const tmp = await mkdtemp(join(tmpdir(), 'books-ai-'));
try {
  // 1. Read every page (or take it from the cache).
  const n = await pageCount(pdf);
  const redo = opt.fresh
    ? new Set(Array.from({ length: n }, (_, i) => i + 1))
    : parsePages(opt.pages, n);
  const pad = (p: number) => String(p).padStart(n >= 100 ? 3 : 2, '0');
  let spent = noUsage();
  console.log(`${pdfName}: ${n} pages → ${rel(work)}`);
  const pages: PageTranscript[] = await mapLimit(
    Array.from({ length: n }, (_, i) => i + 1),
    Number(opt.concurrency) || 2,
    async (p) => {
      const cache = join(work, 'transcribe', `page-${pad(p)}.json`);
      const cached = (await readJson(cache)) as
        | (PageTranscript & { model: string; prompts?: typeof prompts })
        | null;
      const same =
        cached?.model === model &&
        cached.prompts?.transcribe === prompts.transcribe &&
        cached.prompts?.adjudicate === prompts.adjudicate;
      if (cached && same && !redo.has(p)) return cached;
      const [png200, png300] = await Promise.all([
        renderPage(pdf, p, 200, tmp),
        renderPage(pdf, p, 300, tmp),
      ]);
      const t = await transcribePage({ apiKey, model }, p, png200, png300);
      spent = addUsage(spent, t.usage);
      await writeFile(cache, json({ model, prompts, ...t }));
      await writeFile(
        join(work, 'text', `page-${pad(p)}.txt`),
        `${t.lines.map((l) => l.text).join('\n')}\n`,
      );
      const low = t.disputes.filter((d) => !d.verdict || d.verdict.confidence === 'low').length;
      console.log(
        `  page ${p}: ${t.lines.length} lines, ${t.disputes.length} disagreements${low ? ` (${low} low confidence)` : ''}, ${dollars(t.usage)}`,
      );
      return t;
    },
  );

  // 2. Checks.
  const flags: Flag[] = [];
  const counts: Record<number, { reading: number; layer: number; ratio: number | null }> = {};
  for (const p of pages) {
    flags.push(...loopFlags(p.pdfPage, p.lines), ...textFlags(p.pdfPage, p.lines));
    const c = countCheck(p.pdfPage, p.lines, await textLayer(pdf, p.pdfPage));
    counts[p.pdfPage] = { reading: c.reading, layer: c.layer, ratio: c.ratio };
    flags.push(...c.flags);
    if (p.a.lines.length !== p.b.lines.length)
      flags.push({
        page: p.pdfPage,
        level: 'warning',
        code: 'line-count',
        message: `the readings have ${p.a.lines.length} and ${p.b.lines.length} lines (a line skipped or merged in one; see its disagreements)`,
      });
    for (const d of p.disputes)
      if (!d.verdict || d.verdict.confidence === 'low')
        flags.push({
          page: p.pdfPage,
          level: 'error',
          code: 'unsure',
          message: `${d.id}: ${d.verdict ? 'decided with low confidence' : 'not decided'}; a person should look`,
        });
  }
  const { printed, flags: pageFlags } = reconcilePages(pages);
  flags.push(...pageFlags);
  const paras: Para[] = paragraphs(pages, printed);
  if (!paras.some((p) => p.role !== 'note')) throw new Error('no text was read from the PDF');

  // 3. Structure (cached while the paragraphs, prompt and model are the same).
  const targetBook = await readJson(join(bookDir, 'book.json'));
  const targetChapter = await readJson(target);
  const listed: Record<string, unknown>[] = [];
  for (const c of (targetBook?.chapters as Record<string, unknown>[] | undefined) ?? []) {
    const ch = typeof c.file === 'string' ? await readJson(join(bookDir, c.file)) : c;
    if (ch)
      listed.push({
        file: c.file ?? null,
        key: ch.key,
        num: ch.num ?? null,
        titleAr: ch.titleAr ?? null,
      });
  }
  const settings = {
    slug,
    names: targetBook?.names ?? null,
    titleAr: targetBook?.titleAr ?? null,
    chapters: listed,
    thisChapter: targetChapter
      ? {
          key: targetChapter.key,
          num: targetChapter.num ?? null,
          titleAr: targetChapter.titleAr ?? null,
        }
      : null,
  };
  const structureKey = sha(JSON.stringify({ model, prompts, settings, pdfName, file, paras }));
  const structureCache = join(work, 'structure.json');
  const cachedStructure = (await readJson(structureCache)) as {
    key: string;
    data: StructureT;
    attempts: number;
    usage?: Usage;
  } | null;
  let structure: StructureT;
  let sections: PlacedSection[];
  let chapterSentences: boolean;
  let structureUsage = noUsage();
  let attempts = 0;
  const reuse = cachedStructure && cachedStructure.key === structureKey && !opt.fresh;
  const placedFromCache = reuse ? placeSentences(paras, cachedStructure.data, model) : null;
  if (reuse && placedFromCache?.ok) {
    structure = cachedStructure.data;
    ({ sections, chapterSentences } = placedFromCache);
    attempts = cachedStructure.attempts;
    structureUsage = cachedStructure.usage ?? noUsage();
    console.log('structure: from the cache');
  } else {
    const r = await structureChapter({
      apiKey,
      model,
      settings,
      chapterFile: file,
      pdfName,
      paras,
    });
    structure = r.data;
    ({ sections, chapterSentences } = r.placement);
    structureUsage = r.usage;
    attempts = r.attempts;
    spent = addUsage(spent, r.usage);
    await writeFile(
      structureCache,
      json({ key: structureKey, model, prompts, attempts, usage: r.usage, data: r.data }),
    );
    console.log(`structure: ${attempts} attempt(s), ${dollars(r.usage)}`);
  }

  // 4. Write the chapter and its book.
  const outDir = opt.scratch ? join(work, 'book') : bookDir;
  await mkdir(outDir, { recursive: true });
  const review = rel(join(work, 'review.md'));
  const source = aiSource(pdfName, model, review);
  const chapter = chapterJson({ dir: outDir, structure, sections, chapterSentences, pdfName });
  const written: string[] = [join(outDir, file)];
  await writeFile(join(outDir, file), json(chapter));
  const bookFile = join(outDir, 'book.json');
  if (opt.scratch) {
    await writeFile(
      bookFile,
      json(
        scratchBookJson({
          original: targetBook,
          dir: outDir,
          slug,
          file,
          structure,
          source,
          model,
        }),
      ),
    );
    written.push(bookFile);
  } else {
    const book = targetBook
      ? withChapter(targetBook, file)
      : newBookJson({ dir: outDir, slug, file, structure, source, model });
    if (book) {
      await writeFile(bookFile, json(book));
      written.push(bookFile);
    }
  }
  // Format like the rest of the repo's JSON (biome), so `npm run lint` stays clean.
  await promisify(execFile)(join(repoRoot, 'node_modules/.bin/biome'), [
    'format',
    '--write',
    ...written,
  ]).catch((e) => console.warn(`biome format failed: ${(e as Error).message}`));

  // 5. Check the book as the importer will read it.
  let assembled: Awaited<ReturnType<typeof readBook>>;
  try {
    assembled = await readBook(outDir);
  } catch (e) {
    if (e instanceof BookIssues) {
      console.error(e.message);
      process.exitCode = 1;
      throw new Error('the book does not pass the format check; files left as written');
    }
    throw e;
  }

  // 6. Review list and report.
  const diff = targetChapter
    ? { against: rel(target), diff: diffTexts(chapterTexts(targetChapter), chapterTexts(chapter)) }
    : null;
  const doubts = splitDoubts(sections);
  await writeFile(
    join(work, 'review.md'),
    reviewMarkdown({
      chapterFile: rel(join(outDir, file)),
      pdfName,
      model,
      pages,
      printed,
      flags,
      doubts: structure.doubts,
      splitDoubts: doubts,
      diff,
    }),
  );
  const total = pages.reduce((u, p) => addUsage(u, p.usage), structureUsage);
  const errors = flags.filter((f) => f.level === 'error');
  await writeFile(
    join(work, 'report.json'),
    json({
      pdf: pdfName,
      model,
      prompts,
      output: rel(join(outDir, file)),
      pages: pages.map((p) => ({
        pdfPage: p.pdfPage,
        printedPage: printed.get(p.pdfPage),
        linesA: p.a.lines.length,
        linesB: p.b.lines.length,
        lines: p.lines.length,
        disagreements: p.disputes.length,
        lowConfidence: p.disputes.filter((d) => !d.verdict || d.verdict.confidence === 'low')
          .length,
        letters: counts[p.pdfPage],
        usage: p.usage,
      })),
      structure: {
        attempts,
        sections: sections.length,
        sentences: assembled.sentences.length,
        doubts: structure.doubts.length + doubts.length,
      },
      flags,
      diff: diff && {
        against: diff.against,
        same: diff.diff.same,
        removed: diff.diff.removed,
        added: diff.diff.added,
      },
      usage: total,
    }),
  );
  await promisify(execFile)(join(repoRoot, 'node_modules/.bin/biome'), [
    'format',
    '--write',
    join(work, 'report.json'),
    join(work, 'structure.json'),
    join(work, 'transcribe'),
  ]).catch(() => {});

  const disputes = pages.reduce((k, p) => k + p.disputes.length, 0);
  console.log(
    [
      `wrote ${rel(join(outDir, file))}: ${sections.length} sections, ${assembled.sentences.length} sentences in the book`,
      `${disputes} disagreements between readings; ${errors.length} errors, ${flags.length - errors.length} warnings`,
      ...errors
        .slice(0, 10)
        .map((f) => `  error${f.page ? ` p.${f.page}` : ''} ${f.code}: ${f.message}`),
      ...(diff
        ? [
            `against ${diff.against}: ${diff.diff.same} same, ${diff.diff.removed} only there, ${diff.diff.added} only here`,
          ]
        : []),
      `review: ${review}`,
      `cost this run: ${dollars(spent)} (this output in all: ${dollars(total)})`,
    ].join('\n'),
  );

  // 7. Import.
  if (opt['no-import']) console.log('not imported (--no-import)');
  else if (errors.length && !opt.force) {
    console.log(
      `not imported: ${errors.length} check(s) failed. Review, then rerun with --force to import anyway.`,
    );
    process.exitCode = 3;
  } else {
    const { db, client } = createDb();
    try {
      const r = await importBook(db, assembled);
      console.log(
        `imported ${r.slug}: ${r.sentences} sentence(s), ${r.added} new, ${r.changed} changed, ${r.removed} removed`,
      );
    } finally {
      await client.end();
    }
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode ||= 1;
} finally {
  await rm(tmp, { recursive: true, force: true });
}
