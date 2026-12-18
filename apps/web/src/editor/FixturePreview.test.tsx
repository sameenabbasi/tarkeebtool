import * as core from '@tarkeeb/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { examples } from '../app/examples.ts';
import type { EditorViewProps } from './EditorView.tsx';
import { ExamplePreview, FixturePreview } from './FixturePreview.tsx';
import { useFlow } from './label/runtime.ts';
import { currentView, loadDoc, useDoc, useUi } from './store.ts';

vi.mock('./EditorView.tsx', () => ({
  EditorView: ({ place, book, prevHref, nextHref }: EditorViewProps) => (
    <main>
      <h1>{place.label}</h1>
      {book && <p>{book.slug}</p>}
      {prevHref && <a href={prevHref}>Previous</a>}
      {nextHref && <a href={nextHref}>Next</a>}
      <p>{place.line}</p>
    </main>
  ),
}));

const firstWord = () =>
  core
    .partsInOrder(currentView() as core.View)
    .filter((p) => p.wordIndex === 0)
    .map((p) => p.text);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FixturePreview', () => {
  it.each([
    ['blank', ['ذَهَبْتُ']],
    ['split', ['ذَهَبْ', 'تُ']],
  ] as const)(
    'opens %s practice without server identity, sentence navigation or pending labels',
    (mode, parts) => {
      loadDoc('old', core.newDoc('كتب'));
      useUi.getState().select('old-part');
      useFlow.setState({ advancing: 'old-part' });
      render(<FixturePreview mode={mode} />, { wrapper: MemoryRouter });
      expect(screen.getByRole('heading').textContent).toBe('Practice sentences');
      expect(screen.getByText('Sentence 1 of 1')).toBeTruthy();
      expect(screen.queryByRole('link')).toBeNull();
      expect(firstWord()).toEqual(parts);
      expect(useDoc.getState()).toMatchObject({ sentenceId: null, unsaved: [], past: [] });
      expect(useUi.getState().selected).toBeNull();
      expect(useFlow.getState().advancing).toBeNull();
    },
  );

  it('still offers the bare practice sentence if the split cannot be built', () => {
    vi.spyOn(core, 'splitWordOps').mockReturnValue(null);
    render(<FixturePreview mode="split" />, { wrapper: MemoryRouter });
    expect(firstWord()).toEqual(['ذَهَبْتُ']);
  });

  it('loads the selected example afresh when only the route name changes', async () => {
    render(
      <MemoryRouter initialEntries={['/preview/examples/ex01']}>
        <Link to="/preview/examples/ex02">Other example</Link>
        <Routes>
          <Route path="/preview/examples/:name" element={<ExamplePreview />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading').textContent).toBe('Spec examples · ex01');
    expect(useDoc.getState().doc).toEqual(examples.ex01);
    useUi.getState().select('ex01:n2');
    fireEvent.click(screen.getByRole('link', { name: 'Other example' }));
    await screen.findByRole('heading', { name: 'Spec examples · ex02' });
    expect(useDoc.getState().doc).toEqual(examples.ex02);
    expect(useUi.getState().selected).toBeNull();
  });

  it.each(['', 'unknown'])(
    'reports missing example “%s” without replacing the document',
    (name) => {
      const original = core.newDoc('كتب');
      loadDoc('old', original);
      render(
        <MemoryRouter initialEntries={[`/preview/examples/${name}`]}>
          <Routes>
            <Route path="/preview/examples/:name?" element={<ExamplePreview />} />
          </Routes>
        </MemoryRouter>,
      );
      expect(screen.getByText(/No such example:/).textContent?.trim()).toBe(
        `No such example: ${name}`.trim(),
      );
      expect(screen.queryByRole('main')).toBeNull();
      expect(useDoc.getState().doc).toBe(original);
    },
  );
});
