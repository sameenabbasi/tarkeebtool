import { expect, it } from 'vitest';
import { advisories } from '../../src/advise/advisories.ts';
import { docStatus, progress } from '../../src/model/status.ts';
import { irab } from '../../src/project/irab.ts';
import { narrative } from '../../src/project/narrative.ts';
import { build } from '../solving-tarkeeb/build.ts';
import { sentences } from './sentences.ts';

it('every worked analysis of Tasheel al-Nahw builds and is complete', () => {
  const out: string[] = [];
  for (const s of sentences) {
    try {
      const { doc, ops } = build(s.text, s.tree, s.relations);
      const p = progress(doc);
      const adv = advisories(doc)
        .filter((a) => !a.overridden)
        .map((a) => `    ADV ${a.rule}: ${a.message}`);
      out.push(
        `OK   ${s.id} p.${s.pages} ops=${ops} status=${docStatus(doc)} ${JSON.stringify(p)}`,
      );
      out.push(...adv);
      if (adv.length) out.push(`FAIL ${s.id}: advisories`);
      if (process.env.TEXT) {
        out.push(...narrative(doc).map((l) => `    N ${l.text}`));
        out.push(...irab(doc).map((l) => `    I ${'text' in l ? l.text : JSON.stringify(l)}`));
      }
    } catch (e) {
      out.push(`FAIL ${s.id} p.${s.pages}: ${(e as Error).message.split('\n')[0]}`);
    }
  }
  if (process.env.PROBE) console.log(out.join('\n'));
  expect(
    out.filter((l) => l.startsWith('FAIL') || !/^(OK .*status=complete| {4})/.test(l)),
  ).toEqual([]);
});
