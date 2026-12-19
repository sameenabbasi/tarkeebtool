/**
 * Structuring a chapter: the model divides the final paragraphs into sections and sentences, and
 * this module checks it only split them. Pages, origins and Qurʾān references are worked out
 * here from where each sentence sits in the text, never taken from the model.
 */
import { readFileSync } from 'node:fs';
import { addUsage, chat, noUsage, type Usage } from './openrouter.ts';
import { type ReadLineT, Structure, type StructureT } from './schemas.ts';
import { normalizeLine, toArabicDigits, toWesternDigits } from './text.ts';
import type { PageTranscript } from './transcribe.ts';
import { normalizeCitation } from './transcribe.ts';

export const STRUCTURE_PROMPT = readFileSync(
  new URL('./prompts/structure.md', import.meta.url),
  'utf8',
);

export interface Para extends ReadLineT {
  /** "p4.3": printed page 4, its third paragraph. */
  id: string;
  pdfPage: number;
  page: string;
  lineNo: number;
}

/** The chapter's paragraphs in reading order, with their printed pages. Notes included. */
export function paragraphs(pages: PageTranscript[], printed: Map<number, string>): Para[] {
  const out: Para[] = [];
  for (const p of [...pages].sort((a, b) => a.pdfPage - b.pdfPage)) {
    const page = printed.get(p.pdfPage) ?? String(p.pdfPage);
    p.lines.forEach((l, i) => {
      out.push({ ...l, id: `p${page}.${i + 1}`, pdfPage: p.pdfPage, page, lineNo: i + 1 });
    });
  }
  return out;
}

export interface Placed {
  text: string;
  kind: 'heading' | 'text';
  note: string | null;
  page: string;
  origin: string;
  quote: string | null;
}

export interface PlacedSection {
  key: string;
  num: string | null;
  titleAr: string;
  sentences: Placed[];
}

/** Several printed citations as one reference: "الشعراء ٧٨", "الشعراء ٧٩" → "الشعراء ٧٨–٧٩". */
export function mergeCitations(cites: string[]): string | null {
  const runs: { surah: string; from: number; to: number }[] = [];
  const raw: string[] = [];
  for (const c of cites.map(normalizeCitation)) {
    const m = /^(.+?) ([0-9٠-٩]+)(?:–([0-9٠-٩]+))?$/.exec(c);
    if (!m) {
      if (!raw.includes(c)) raw.push(c);
      continue;
    }
    const surah = m[1] as string;
    const from = Number(toWesternDigits(m[2] as string));
    const to = Number(toWesternDigits((m[3] ?? m[2]) as string));
    const last = runs[runs.length - 1];
    if (last && last.surah === surah && from >= last.from && from <= last.to + 1)
      last.to = Math.max(last.to, to);
    else runs.push({ surah, from, to });
  }
  const parts = [
    ...runs.map(
      (r) =>
        `${r.surah} ${toArabicDigits(String(r.from))}${r.to > r.from ? `–${toArabicDigits(String(r.to))}` : ''}`,
    ),
    ...raw,
  ];
  return parts.length ? parts.join('، ') : null;
}

export type Placement =
  | { ok: true; sections: PlacedSection[]; chapterSentences: boolean }
  | { ok: false; problem: string };

const shortModel = (model: string) => model.slice(model.lastIndexOf('/') + 1);
const pageSpan = (pages: string[]) => {
  const u = [...new Set(pages)];
  return u.length === 1 ? (u[0] as string) : `${u[0]}–${u[u.length - 1]}`;
};
const window = (s: string, at: number) =>
  `${at > 30 ? '…' : ''}${s.slice(Math.max(0, at - 30), at)}⟨here⟩${s.slice(at, at + 50)}…`;

/**
 * Checks that the model's sentences, joined with single spaces, are the kept paragraphs joined
 * the same way, and places each sentence in them: its page, origin and Qurʾān reference.
 */
export function placeSentences(paras: Para[], s: StructureT, model: string): Placement {
  const kept = paras.filter((p) => p.role !== 'note');
  const spans: { start: number; end: number; para: Para }[] = [];
  let stream = '';
  for (const p of kept) {
    if (stream) stream += ' ';
    spans.push({ start: stream.length, end: stream.length + p.text.length, para: p });
    stream += p.text;
  }
  type Raw = {
    text: string;
    kind: 'heading' | 'text';
    note: string | null;
    start: number;
    end: number;
  };
  const sections: { key: string; num: string | null; titleAr: string; raws: Raw[] }[] = [];
  let pos = 0;
  let n = 0;
  for (const sec of s.sections) {
    const raws: Raw[] = [];
    for (const sent of sec.sentences) {
      n++;
      const text = normalizeLine(sent.text);
      if (!text) continue;
      if (pos > 0) {
        if (stream[pos] !== ' ')
          return {
            ok: false,
            problem: `sentence ${n} (“${text}”) starts where the text has no space between two sentences: ${window(stream, pos)}`,
          };
        pos++;
      }
      if (stream.slice(pos, pos + text.length) !== text) {
        const want = stream.slice(pos, pos + text.length + 10);
        return {
          ok: false,
          problem: `sentence ${n} (“${text}”) is not the text at that point, which reads “${want}…”. Copy the text, do not edit it.`,
        };
      }
      raws.push({ text, kind: sent.kind, note: sent.note, start: pos, end: pos + text.length });
      pos += text.length;
    }
    sections.push({ key: sec.key, num: sec.num, titleAr: normalizeLine(sec.titleAr), raws });
  }
  if (pos < stream.length)
    return {
      ok: false,
      problem: `the sentences stop before the end of the text; the rest is missing from: ${window(stream, pos)}`,
    };

  const all = sections.flatMap((x) => x.raws);
  const parasOf = (r: Raw) => spans.filter((sp) => sp.start < r.end && r.start < sp.end);
  // How many sentences each paragraph is cut into, for "(i/n)".
  const pieces = new Map<string, Raw[]>();
  const piecesOf = (id: string) => {
    let list = pieces.get(id);
    if (!list) {
      list = [];
      pieces.set(id, list);
    }
    return list;
  };
  for (const r of all) for (const sp of parasOf(r)) piecesOf(sp.para.id).push(r);
  const label = shortModel(model);

  const place = (r: Raw): Placed => {
    const ps = parasOf(r);
    let origin = ps.map((sp) => `p.${sp.para.page} l.${sp.para.lineNo}`).join(' + ');
    const first = ps[0]?.para;
    if (ps.length === 1 && first) {
      const list = piecesOf(first.id);
      if (list.length > 1) origin += ` (${list.indexOf(r) + 1}/${list.length})`;
    }
    // A paragraph's citations go to its pieces that quote (﴿ ﴾), else to its last piece.
    const cites: string[] = [];
    for (const sp of ps) {
      if (!sp.para.citations.length) continue;
      const list = piecesOf(sp.para.id);
      const quoting = list.filter((x) => /[﴿﴾]/.test(x.text));
      const owners = quoting.length ? quoting : list.slice(-1);
      if (owners.includes(r)) cites.push(...sp.para.citations);
    }
    return {
      text: r.text,
      kind: r.kind,
      note: r.note,
      page: pageSpan(ps.map((sp) => sp.para.page)),
      origin: `${label} ${origin}`,
      quote: mergeCitations(cites),
    };
  };

  const placed: PlacedSection[] = sections
    .filter((x) => x.raws.length)
    .map((x) => {
      const sentences = x.raws.map(place);
      const head = sentences[0];
      // A section's title is its heading sentence, as printed.
      return {
        key: x.key,
        num: x.num,
        titleAr: head?.kind === 'heading' ? head.text : x.titleAr,
        sentences,
      };
    });
  const only = placed[0];
  const chapterSentences = placed.length === 1 && only?.key === 'text';
  return { ok: true, sections: placed, chapterSentences };
}

/** Paragraphs whose split differs from a plain cut after . ؟ ! — for a person to glance at. */
export function splitDoubts(sections: PlacedSection[]): string[] {
  const byOrigin = new Map<string, string[]>();
  const out: string[] = [];
  for (const s of sections.flatMap((x) => x.sentences)) {
    if (s.origin.includes(' + ')) {
      out.push(`${s.origin}: one sentence joins paragraphs: “${s.text}”`);
      continue;
    }
    const m = / (p\.\S+ l\.\d+)( \(\d+\/\d+\))?$/.exec(s.origin);
    if (!m) continue;
    byOrigin.set(m[1] as string, [...(byOrigin.get(m[1] as string) ?? []), s.text]);
  }
  for (const [where, texts] of byOrigin) {
    const naive = texts.join(' ').split(/(?<=[.؟!])\s+/u);
    if (naive.join('|') !== texts.join('|'))
      out.push(
        `${where}: split as ${texts.map((t) => `“${t}”`).join(' · ')}; a plain cut after . ؟ ! gives ${naive.map((t) => `“${t}”`).join(' · ')}`,
      );
  }
  return out;
}

export interface StructureInput {
  apiKey: string;
  model: string;
  /** What the model is told about the book: names, chapters, and this chapter if listed. */
  settings: Record<string, unknown>;
  chapterFile: string;
  pdfName: string;
  paras: Para[];
  fetch?: typeof fetch;
}

/** Asks for the structure, and once more with the problem if it fails the check. */
export async function structureChapter(input: StructureInput): Promise<{
  data: StructureT;
  placement: Extract<Placement, { ok: true }>;
  usage: Usage;
  attempts: number;
}> {
  const text = [
    `Book settings: ${JSON.stringify(input.settings, null, 1)}`,
    `Chapter file: ${input.chapterFile}`,
    `PDF file name: ${input.pdfName}`,
    'Paragraphs:',
    ...input.paras.map((p) =>
      JSON.stringify({
        id: p.id,
        page: p.page,
        role: p.role,
        number: p.number,
        citations: p.citations,
        text: p.text,
      }),
    ),
  ].join('\n');
  let usage = noUsage();
  let extra = '';
  for (let attempt = 1; ; attempt++) {
    const r = await chat({
      apiKey: input.apiKey,
      model: input.model,
      name: 'chapter_structure',
      schema: Structure,
      system: STRUCTURE_PROMPT,
      content: [{ type: 'text', text: text + extra }],
      reasoning: 'medium',
      maxTokens: 64000,
      ...(input.fetch ? { fetch: input.fetch } : {}),
    });
    usage = addUsage(usage, r.usage);
    const placement = placeSentences(input.paras, r.data, input.model);
    if (placement.ok) return { data: r.data, placement, usage, attempts: attempt };
    if (attempt === 2)
      throw new Error(`The structure changed the text, twice; stopping.\n${placement.problem}`);
    extra = `\n\nYour previous answer was rejected by the check: ${placement.problem}\nYour previous answer was:\n${JSON.stringify(r.data)}\nAnswer again, in full, copying the text exactly.`;
  }
}
