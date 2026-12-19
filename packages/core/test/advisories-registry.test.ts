import { expect, it, vi } from 'vitest';
import { advisories } from '../src/advise/advisories.ts';
import { constructionsFor } from '../src/advise/compat.ts';
import type { registry } from '../src/registry/index.ts';
import { pair } from './model-fixtures.ts';

// Exercise the reader with incomplete registry data without mutating the shared tables.
vi.mock('../src/registry/registry.json', async (importOriginal) => {
  const { default: data } = await importOriginal<{ default: typeof registry }>();
  return {
    default: {
      ...data,
      attributeGroups: [],
      constructions: data.constructions.map((cx) =>
        cx.id === 'cx/murakkab_tawsifi' ? { ...cx, content: '(manut,' } : cx,
      ),
    },
  };
});

it('still ranks a construction with unreadable slots, without guessing what is required', () => {
  const options = constructionsFor([{ role: 'role/manut' }, { role: null }]);
  expect(options.find(({ cx }) => cx.id === 'cx/murakkab_tawsifi')).toMatchObject({
    matched: 0,
    unexpected: 1,
    missing: 0,
  });
});

it('keeps case advice even without the section heading or content model', () => {
  const { doc, sentence, first, second, firstEdge, secondEdge } = pair('زيد الكريم');
  sentence.construction = 'cx/murakkab_tawsifi';
  firstEdge.role = 'role/manut';
  first.wordClass = 'class/alam';
  first.attrs = { 'attr/inflection_state': 'rafa' };
  secondEdge.role = 'role/naat';
  second.wordClass = 'class/sifa_mushabbaha';
  second.attrs = { 'attr/inflection_state': 'nasb' };
  expect(advisories(doc)).toMatchObject([
    {
      rule: 'role/naat#agree:case',
      target: { edge: secondEdge.id },
      message: expect.stringContaining('رفع, this one نصب'),
    },
  ]);
});
