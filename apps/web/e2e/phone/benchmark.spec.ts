import { expect, type Locator, test } from '@playwright/test';
import { practice } from './practice.ts';

/**
 * The phone benchmark (docs/HANDOFF-mobile.md §1, §7; plan 4i): the practice sentence from
 * /preview/blank to Complete by taps only (the flow: `practice.ts`). Every tap counts; waiting
 * doesn't. At most 31: open, Ask both, Split, Make part (4), six types and roles (12), two
 * groups (12) and the sentence (3).
 */

test('taps only: the practice sentence to Complete in at most 31 taps', async ({
  page: p,
}, info) => {
  let taps = 0;
  const tap = async (l: Locator) => {
    taps++;
    await l.tap();
  };
  await p.goto('/preview/blank');
  await practice(p, tap);

  console.log(`BENCHMARK phone taps (${info.project.name}): ${taps} taps`);
  info.annotations.push({ type: 'benchmark: taps only', description: `${taps} taps` });
  expect(taps).toBeLessThanOrEqual(31);
});
