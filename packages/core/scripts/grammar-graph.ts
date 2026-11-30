/**
 * Draws the grammar registry (spec §12) as SVG files. The graph, its layout and the drawing live in
 * `src/grammar-graph/` (shared with the app's Grammar map); this is the command line around them.
 *
 *   grammar.svg              construction → role slot → filler (category / construction / word
 *                            class) → word-class tree; roles grouped by family, coloured by case
 *   overview.svg             constructions and categories only, roles folded into edge labels
 *   constructions/<slug>.svg one per construction: its slots, what fills each, what else attaches
 *   sarf.svg                 word forms: verb forms, kinds of noun, declension classes and their
 *                            signs (docs/HANDOFF-sarf.md §7)
 *
 *   npm run graph                                  write docs/grammar-graph/
 *   npm run graph -- --out <dir>                   write somewhere else
 *   npm run graph -- --only grammar|overview|constructions|sarf
 *   npm run graph -- --embed-fonts                 embed Amiri (≈ +200 KB a file)
 *
 * Flow runs right to left, as Arabic reads. Construction nodes link to their own file.
 * Runs under tsx: plain node can't import registry/index.ts (its JSON import has no attribute).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import {
  type ElkEngine,
  type ElkNodeJson,
  fileLink,
  type GraphView,
  graphSvg,
  layoutGraph,
  registry,
  type ViewLink,
  viewFile,
  viewGraph,
} from '../src/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');

const elk = new ELK();
const engine: ElkEngine = {
  layout: (g) => elk.layout(g as ElkNode) as unknown as Promise<ElkNodeJson>,
};

/** Links between the files written here; the folder has no focus views, so none to one. */
const link: ViewLink = (to, from) => (to.kind === 'focus' ? undefined : fileLink(to, from));

async function write(dir: string, view: GraphView, fontCss: string) {
  const g = viewGraph(view);
  const lay = await layoutGraph(g, engine);
  const file = join(dir, viewFile(view));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, graphSvg(view, lay, { link, fontCss }));
  return g;
}

const jobs: Record<string, (dir: string, fontCss: string) => Promise<string>> = {
  async grammar(dir, fontCss) {
    const g = await write(dir, { kind: 'map' }, fontCss);
    return `${join(dir, 'grammar.svg')}: ${g.nodes.length} nodes, ${g.edges.length} edges, ${g.groups.length} groups`;
  },
  async overview(dir, fontCss) {
    const g = await write(dir, { kind: 'overview' }, fontCss);
    return `${join(dir, 'overview.svg')}: ${g.nodes.length} nodes, ${g.edges.length} edges`;
  },
  async constructions(dir, fontCss) {
    for (const cx of registry.constructions)
      await write(dir, { kind: 'construction', id: cx.id }, fontCss);
    return `${join(dir, 'constructions')}/: ${registry.constructions.length} constructions`;
  },
  async sarf(dir, fontCss) {
    const g = await write(dir, { kind: 'sarf' }, fontCss);
    return `${join(dir, 'sarf.svg')}: ${g.nodes.length} nodes, ${g.edges.length} edges, ${g.groups.length} bands`;
  },
};

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  // npm runs workspace scripts in the package folder; INIT_CWD is where the user typed the command.
  const cwd = process.env.INIT_CWD ?? process.cwd();
  const out = resolve(cwd, arg('--out') ?? join(repo, 'docs/grammar-graph'));
  const only = arg('--only');
  if (only && !(only in jobs)) {
    console.error(`--only takes ${Object.keys(jobs).join(' | ')}, not "${only}"`);
    process.exit(1);
  }
  let fontCss = '';
  if (process.argv.includes('--embed-fonts')) {
    const files = join(repo, 'node_modules/@fontsource/amiri/files');
    fontCss = ([400, 700] as const)
      .map((wgt) => {
        const data = readFileSync(join(files, `amiri-arabic-${wgt}-normal.woff2`)).toString(
          'base64',
        );
        return `@font-face{font-family:Amiri;font-weight:${wgt};src:url(data:font/woff2;base64,${data}) format('woff2')}`;
      })
      .join('');
  }
  mkdirSync(out, { recursive: true });
  for (const [name, job] of Object.entries(jobs)) {
    if (only && only !== name) continue;
    console.log(await job(out, fontCss));
  }
}

await main();
