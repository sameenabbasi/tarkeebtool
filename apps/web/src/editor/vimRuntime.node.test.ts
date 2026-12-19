// @vitest-environment node
import { expect, it } from 'vitest';
import { examples } from '../app/examples.ts';
import { loadDoc, useUi } from './store.ts';
import { partLabelled } from './vimRuntime.ts';

it('can remember an edit without a browser or a pointer listener', () => {
  const doc = examples.ex01;
  if (!doc) throw new Error('Missing ex01');
  loadDoc(null, doc);
  partLabelled('ex01:n2');
  expect(useUi.getState().lastEdit).toEqual({ kind: 'part', type: 'ism', role: 'role/fail' });
});
