import { caseColours } from '@tarkeeb/core';
import { expect, it } from 'vitest';
import { CASE_GROUPS } from './caseGroups.ts';

it('names every case colour in Arabic and English, then explains the follower ring', () => {
  expect(CASE_GROUPS.map((g) => g.id)).toEqual([...Object.keys(caseColours), 'follow']);
  for (const group of CASE_GROUPS) {
    expect(group.ar).toMatch(/\p{Script=Arabic}/u);
    expect(group.en).toMatch(/[a-z]/i);
  }
  expect(CASE_GROUPS.at(-1)?.en).toContain("takes its head's colour");
});
