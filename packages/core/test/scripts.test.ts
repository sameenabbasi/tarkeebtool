import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOOK_FORMAT, CHAPTER_FORMAT } from '../src/books/format.ts';
import { registry, slugOf } from '../src/registry/index.ts';

const repo = join(import.meta.dirname, '../../..');
const scripts = 'packages/core/scripts';
const argv = process.argv;
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'tarkeeb-scripts-'));
  // Give the entry points a temporary repository for their script-relative inputs and outputs.
  vi.doMock('node:url', async (original) => ({
    ...(await original<typeof import('node:url')>()),
    fileURLToPath(url: string | URL) {
      const file = fileURLToPath(url);
      return dirname(file) === join(repo, scripts) ? join(root, scripts, basename(file)) : file;
    },
  }));
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
});

afterEach(() => {
  process.argv = argv;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.doUnmock('node:url');
  vi.resetModules();
  rmSync(root, { recursive: true, force: true });
});

const commands = {
  'book-schema': () => import('../scripts/book-schema.ts'),
  'build-registry': () => import('../scripts/build-registry.ts'),
  'grammar-graph': () => import('../scripts/grammar-graph.ts'),
};

function run(script: keyof typeof commands, ...args: string[]) {
  vi.resetModules();
  process.argv = [process.execPath, join(root, scripts, `${script}.ts`), ...args];
  return commands[script]();
}

describe('book-schema', () => {
  it('exports both schemas without writing on import', async () => {
    const { schemaDir, schemas } = await import('../scripts/book-schema.ts');
    expect(schemaDir).toBe(join(root, 'docs/book-format'));
    expect(Object.keys(schemas())).toEqual(['book.schema.json', 'chapter.schema.json']);
    expect(existsSync(schemaDir)).toBe(false);
  });

  it('writes versioned schemas and accepts formatting-only changes in --check', async () => {
    await run('book-schema');
    for (const [name, format] of [
      ['book', BOOK_FORMAT],
      ['chapter', CHAPTER_FORMAT],
    ] as const) {
      const file = join(root, 'docs/book-format', `${name}.schema.json`);
      const schema = JSON.parse(readFileSync(file, 'utf8'));
      expect(schema).toMatchObject({
        $id: `${name}.schema.json`,
        title: format,
        properties: { format: { const: format } },
      });
      writeFileSync(file, JSON.stringify(schema));
    }
    await run('book-schema', '--check');
    expect(console.error).not.toHaveBeenCalled();
  });

  it('reports both a stale and a missing schema before failing, without fixing either', async () => {
    const dir = join(root, 'docs/book-format');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'book.schema.json'), '{}');
    await expect(run('book-schema', '--check')).rejects.toThrow('exit 1');
    for (const name of ['book', 'chapter']) {
      expect(console.error).toHaveBeenCalledWith(
        `${name}.schema.json is out of date: run npm run book-schema`,
      );
    }
    expect(readFileSync(join(dir, 'book.schema.json'), 'utf8')).toBe('{}');
    expect(existsSync(join(dir, 'chapter.schema.json'))).toBe(false);
  });
});

describe('build-registry', () => {
  const yaml = 'docs/tarkib-spec/registry';
  const output = 'packages/core/src/registry/registry.json';

  it('can be imported without writing and rejects duplicate YAML keys', async () => {
    const dir = join(root, yaml);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'meta.yaml'), 'version: 1\nversion: 2\n');
    const { compile } = await import('../scripts/build-registry.ts');
    expect(() => compile()).toThrow(/unique/i);
    expect(existsSync(join(root, output))).toBe(false);
  });

  it('compiles the registry and detects byte-level drift without overwriting it', async () => {
    cpSync(join(repo, yaml), join(root, yaml), { recursive: true });
    mkdirSync(join(root, 'packages/core/src/registry'), { recursive: true });
    await run('build-registry');
    const file = join(root, output);
    const compiled = readFileSync(file, 'utf8');
    expect(JSON.parse(compiled)).toEqual(registry);
    await run('build-registry', '--check');
    expect(console.error).not.toHaveBeenCalled();

    writeFileSync(file, compiled.trimEnd());
    await expect(run('build-registry', '--check')).rejects.toThrow('exit 1');
    expect(console.error).toHaveBeenCalledWith(
      'registry.json is out of date: run npm run registry',
    );
    expect(readFileSync(file, 'utf8')).toBe(compiled.trimEnd());
  });
});

describe('grammar-graph', () => {
  it('publishes all views with relative links but no links to app-only focus views', async () => {
    vi.stubEnv('INIT_CWD', undefined);
    await run('grammar-graph');
    const out = join(root, 'docs/grammar-graph');
    const svg = (name: string) => readFileSync(join(out, `${name}.svg`), 'utf8');
    expect(svg('grammar')).toContain('href="constructions/jumla_ismiyya.svg"');
    expect(svg('grammar')).not.toContain('@font-face');
    expect(svg('overview')).toContain('Constructions overview');
    expect(svg('sarf')).toContain('Word forms (ṣarf)');
    expect(svg('sarf')).not.toContain('href="focus/');
    expect(readdirSync(join(out, 'constructions')).sort()).toEqual(
      registry.constructions.map((cx) => `${slugOf(cx.id)}.svg`).sort(),
    );
    expect(svg('constructions/jumla_ismiyya')).toContain('href="../grammar.svg"');
    expect(console.log).toHaveBeenCalledWith(
      `${join(out, 'constructions')}/: ${registry.constructions.length} constructions`,
    );
  }, 60_000);

  it('resolves --out from the caller and embeds both Amiri weights in the selected view', async () => {
    const fonts = join(root, 'node_modules/@fontsource/amiri/files');
    mkdirSync(fonts, { recursive: true });
    const weights = [400, 700];
    for (const weight of weights) {
      writeFileSync(join(fonts, `amiri-arabic-${weight}-normal.woff2`), `font-${weight}`);
    }
    vi.stubEnv('INIT_CWD', root);
    await run('grammar-graph', '--out', 'export', '--only', 'overview', '--embed-fonts');
    const dir = join(root, 'export');
    expect(readdirSync(dir)).toEqual(['overview.svg']);
    const svg = readFileSync(join(dir, 'overview.svg'), 'utf8');
    for (const weight of weights) {
      const font = Buffer.from(`font-${weight}`);
      expect(svg).toContain(
        `font-weight:${weight};src:url(data:font/woff2;base64,${font.toString('base64')})`,
      );
    }
  });

  it('lists valid views for an unknown --only and creates no output', async () => {
    await expect(run('grammar-graph', '--only', 'focus')).rejects.toThrow('exit 1');
    expect(console.error).toHaveBeenCalledWith(
      '--only takes grammar | overview | constructions | sarf, not "focus"',
    );
    expect(existsSync(join(root, 'docs/grammar-graph'))).toBe(false);
  });
});

it('importcheck counts OCR lines, rejected lines and individual issues separately per system', async () => {
  const qari = join(root, 'qari');
  const plain = join(root, 'plain');
  mkdirSync(qari);
  mkdirSync(plain);
  writeFileSync(join(qari, 'page-1.txt'), '<p> ١٢ </p><p>قال <b>إبراهيم</b></p>abc<br/>ﻻ');
  writeFileSync(join(qari, 'page-02.txt'), '42\n\nوكان آزر يبيع الصنام.');
  writeFileSync(join(qari, 'page-other.txt'), 'not a page');
  writeFileSync(join(plain, 'page-1.txt'), 'قال إبراهيم');
  process.argv = [process.execPath, 'importcheck.ts', qari, plain];
  await import('../../../data/ocr/scripts/importcheck.ts');
  expect(console.log).toHaveBeenCalledTimes(1);
  expect(JSON.parse(vi.mocked(console.log).mock.calls[0]?.[0])).toEqual({
    qari: {
      lines: 4,
      rejected: 3,
      byCode: { 'no-arabic': 2, 'presentation-form': 1, 'known-corruption': 1 },
    },
    plain: { lines: 1, rejected: 0, byCode: {} },
  });
});
