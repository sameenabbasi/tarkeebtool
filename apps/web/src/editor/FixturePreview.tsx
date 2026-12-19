import { type AnalysisDoc, applyOp, makeView, newDoc, splitWordOps } from '@tarkeeb/core';
import { useState } from 'react';
import { useParams } from 'react-router';
import { examples } from '../app/examples.ts';
import shell from '../app/Shell.module.css';
import { EditorView } from './EditorView.tsx';
import { resetFlow } from './label/runtime.ts';
import { resetPass } from './sarf/passRuntime.ts';
import { loadDoc, useUi } from './store.ts';

/**
 * The editor without a database (no autosave, no vocab): `blank` is the practice sentence bare,
 * `split` has ذَهَبْتُ already cut into ذَهَبْ + تُ (the labelling-flow fixture), and
 * /preview/examples/exNN opens one of the spec's eight worked analyses.
 */
export type PreviewMode = 'blank' | 'split' | 'example';

const PRACTICE = 'ذَهَبْتُ مِنَ البَيْتِ إِلَى المَسْجِدِ';

function fixture(mode: PreviewMode, name?: string): AnalysisDoc | undefined {
  if (mode === 'example') return name ? examples[name] : undefined;
  const bare = newDoc(PRACTICE);
  if (mode === 'blank') return bare;
  const op = splitWordOps(makeView(bare), 0, ['ذَهَبْ', 'تُ'], () => crypto.randomUUID());
  return op ? applyOp(bare, op).doc : bare;
}

export function FixturePreview({ mode }: { mode: PreviewMode }) {
  const { name } = useParams();
  const [doc] = useState(() => {
    const d = fixture(mode, name);
    if (d) {
      loadDoc(null, d);
      useUi.getState().reset();
      resetFlow();
      resetPass();
    }
    return d;
  });
  if (!doc) return <p className={shell.message}>No such example: {name}</p>;
  const label = mode === 'example' ? `Spec examples · ${name}` : 'Practice sentences';
  return (
    <EditorView
      place={{ label, line: 'Sentence 1 of 1', title: 'Sentence 1', index: 1, size: 1 }}
      book={null}
      prevHref={null}
      nextHref={null}
    />
  );
}

/** /preview/examples/:name — remounts per example, so each loads fresh. */
export function ExamplePreview() {
  const { name } = useParams();
  return <FixturePreview key={name} mode="example" />;
}
