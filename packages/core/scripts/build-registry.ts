/**
 * Compiles the grammar registry (docs/tarkib-spec/registry/*.yaml, the source of truth) into
 * packages/core/src/registry/registry.json, which the app loads. Spec §12.3 steps 1–2 and 5;
 * the cross-reference checks run as unit tests (test/registry.test.ts).
 *
 *   node packages/core/scripts/build-registry.ts          write the JSON
 *   node packages/core/scripts/build-registry.ts --check  exit 1 if the JSON is out of date
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '../../../docs/tarkib-spec/registry');
const out = join(here, '../src/registry/registry.json');

// Strict parsing: a repeated key in one entry is an error (PyYAML would silently keep the last
// value, which once dropped a note and a source).
const load = (name: string) =>
  parse(readFileSync(join(src, name), 'utf8')) as Record<string, unknown>;

export function compile(): string {
  const meta = load('meta.yaml');
  const roles = load('roles.yaml');
  const cxs = load('constructions.yaml');
  const cats = load('categories.yaml');
  const wc = load('word_classes.yaml');
  const rels = load('relations.yaml');
  const attrs = load('attributes.yaml');
  const decls = load('declensions.yaml');
  const pats = load('patterns.yaml');
  const compiled = {
    name: meta.registry,
    version: meta.version,
    status: meta.status,
    defaults: meta.defaults,
    schools: meta.schools,
    authorities: meta.authorities,
    sources: meta.sources,
    families: roles.families,
    roles: roles.roles,
    constructions: cxs.constructions,
    presets: cxs.presets,
    categories: cats.categories,
    classDefaults: cats.class_defaults,
    classes: wc.classes,
    lexgroups: wc.lexgroups,
    attributeGroups: attrs.groups,
    attributes: attrs.attributes,
    relations: rels.relations,
    abstractGovernors: rels.abstract_governors,
    facets: load('facets.yaml').facets,
    qualifiers: load('qualifiers.yaml').qualifiers,
    predicates: load('predicates.yaml').predicates,
    projections: load('projections.yaml').projections,
    particles: load('particles.yaml').particles,
    declensionOriginal: decls.original,
    declensions: decls.declensions,
    estimates: decls.estimates,
    babKinds: pats.kinds,
    abwab: pats.abwab,
    paradigms: pats.paradigms,
  };
  return `${JSON.stringify(compiled, null, 1)}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const json = compile();
  if (process.argv.includes('--check')) {
    const current = readFileSync(out, 'utf8');
    if (current !== json) {
      console.error('registry.json is out of date: run npm run registry');
      process.exit(1);
    }
  } else {
    writeFileSync(out, json);
    console.log(`wrote ${out}`);
  }
}
