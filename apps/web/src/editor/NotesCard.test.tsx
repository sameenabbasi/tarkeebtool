import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  type AttrValue,
  type Bank,
  blankEntry,
  makeView,
  newDoc,
  partsInOrder,
  type VerbEntry,
} from '@tarkeeb/core';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../app/api.ts';
import { TOAST_HOLD } from '../ui/motion.ts';
import { bankOf, NotesCard } from './NotesCard.tsx';
import { loadDoc, useDoc, useUi } from './store.ts';

beforeEach(() => {
  useUi.getState().reset();
  useUi.getState().toggleNotes(true);
});
afterEach(() => {
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function word(text: string, wordClass?: string, attrs?: Record<string, AttrValue>) {
  const doc = newDoc(text);
  const leaf = Object.values(doc.nodes).find((n) => n.kind === 'leaf');
  if (leaf?.kind !== 'leaf') throw new Error('Missing leaf');
  if (wordClass) leaf.wordClass = wordClass;
  if (attrs) leaf.attrs = attrs;
  const part = partsInOrder(makeView(doc))[0];
  if (!part) throw new Error('Missing word');
  return { doc, part };
}

function show({ part }: ReturnType<typeof word>, bank: Bank, phone = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NotesCard
        part={part}
        bank={bank}
        sheet={phone ? { side: false, state: 'enter' } : undefined}
      />
    </QueryClientProvider>,
  );
}

const save = () => screen.getByRole('button', { name: 'Save to vocab bank' });
const field = (name: string) => screen.getByRole('textbox', { name });

describe('NotesCard vocab links', () => {
  it('creates an ism from the written word, cleans empty fields and keeps the draft on refetch', async () => {
    const noun = word('بَيْتٌ', 'class/ism');
    expect(bankOf(noun.part)).toBe('ism');
    const old = { bank: 'fil', entryId: 'old' } as const;
    loadDoc('s1', noun.doc, { other: old });
    const create = vi.spyOn(api, 'createVocab').mockResolvedValue({ id: 'house' });
    const fetch = vi.spyOn(api, 'vocabEntry').mockResolvedValue({
      id: 'house',
      entry: {
        ...blankEntry('ism', noun.part.text),
        english: 'server version',
        root: ['ب', 'ي', 'ت'],
      },
      seenIn: [],
    });
    show(noun, 'ism');
    expect(screen.getByText('Files to the Isms bank')).toBeTruthy();
    expect(screen.getByDisplayValue(noun.part.text)).toBe(screen.getByLabelText(/^Singular/));
    fireEvent.change(field('English'), { target: { value: 'house' } });
    fireEvent.change(field('Note'), { target: { value: '  ' } });
    fireEvent.click(save());
    expect((await screen.findByRole('status')).textContent).toBe('Saved');
    const entry = { ...blankEntry('ism', noun.part.text), english: 'house' };
    expect(create).toHaveBeenCalledExactlyOnceWith('isms', entry, {
      sentenceId: 's1',
      nodeId: noun.part.id,
    });
    expect(useDoc.getState().vocab).toEqual({
      other: old,
      [noun.part.id]: { bank: 'ism', entryId: 'house' },
    });
    expect(screen.getByText('In the Isms bank')).toBeTruthy();
    // The refetch makes new facts available, but does not apply them or replace the draft.
    expect((await screen.findByText(/^Sets:/)).textContent).toBe('Sets: root ب ي ت.');
    expect(fetch).toHaveBeenCalledWith('isms', 'house');
    expect(useDoc.getState().past).toEqual([]);
    expect(screen.getByDisplayValue('house')).toBe(field('English'));
    fireEvent.change(field('Note'), { target: { value: 'home' } });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('updates a linked particle, showing errors without discarding the edit or creating a duplicate', async () => {
    const particle = word('مِنْ', 'class/harf_jarr');
    const { id } = particle.part;
    expect(bankOf(particle.part)).toBe('harf');
    loadDoc('s1', particle.doc, { [id]: { bank: 'harf', entryId: 'from' } });
    const entry = { ...blankEntry('harf', 'مِنْ'), meaning: 'from' };
    vi.spyOn(api, 'vocabEntry').mockResolvedValue({ id: 'from', entry, seenIn: [] });
    const update = vi
      .spyOn(api, 'updateVocab')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ id: 'from' });
    show(particle, 'harf');
    const input = await screen.findByDisplayValue('from');
    fireEvent.change(input, { target: { value: 'from, of' } });
    fireEvent.click(save());
    expect((await screen.findByRole('alert')).textContent).toBe('offline');
    expect(screen.getByDisplayValue('from, of')).toBe(input);
    fireEvent.click(save());
    expect((await screen.findByRole('status')).textContent).toBe('Saved');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(update).toHaveBeenLastCalledWith(
      'particles',
      'from',
      { ...entry, meaning: 'from, of' },
      { sentenceId: 's1', nodeId: id },
    );
    expect(useDoc.getState().past).toEqual([]);
  });

  it('refuses a queued save if the editor has become a read-only preview before reconnecting', async () => {
    onlineManager.setOnline(false);
    const particle = word('وَ', 'class/harf');
    loadDoc('s1', particle.doc);
    const create = vi.spyOn(api, 'createVocab').mockResolvedValue({ id: 'and' });
    show(particle, 'harf');
    fireEvent.click(save());
    expect((await screen.findByRole('button', { name: 'Saving…' })).hasAttribute('disabled')).toBe(
      true,
    );
    act(() => loadDoc(null, particle.doc));
    onlineManager.setOnline(true);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Open a sentence from a book to save words.',
    );
    expect(save().title).toBe('Previews are read-only');
    expect(save().hasAttribute('disabled')).toBe(true);
    expect(create).not.toHaveBeenCalled();
  });

  it('a word without a class has no default bank; Escape leaves the field before closing the card', () => {
    const untyped = word('كَلِمَة');
    expect(bankOf(untyped.part)).toBeUndefined();
    loadDoc(null, untyped.doc);
    render(<button type="button">Notes</button>);
    const opener = screen.getByRole('button', { name: 'Notes' });
    opener.focus();
    show(untyped, 'ism');
    const card = screen.getByRole('region', { name: `Notes for ${untyped.part.text}` });
    field('English').focus();
    fireEvent.keyDown(field('English'), { key: 'Escape' });
    expect(document.activeElement).toBe(card);
    expect(useUi.getState().notesOpen).toBe(true);
    fireEvent.keyDown(card, { key: 'Escape' });
    expect(useUi.getState().notesOpen).toBe(false);
    expect(document.activeElement).toBe(opener);
  });
});

async function linkedVerb(
  entry: Partial<VerbEntry>,
  attrs?: Record<string, AttrValue>,
  phone = false,
) {
  const verb = word('بَاعَ', 'class/fiil_madi', attrs);
  const { id } = verb.part;
  expect(bankOf(verb.part)).toBe('fil');
  loadDoc('s1', verb.doc, { [id]: { bank: 'fil', entryId: 'sell' } });
  vi.spyOn(api, 'vocabEntry').mockResolvedValue({
    id: 'sell',
    seenIn: [],
    entry: { ...blankEntry('fil', verb.part.text), english: 'sell', ...entry },
  });
  show(verb, 'fil', phone);
  await screen.findByDisplayValue('sell');
  return id;
}

const root = ['ب', 'ي', 'ع'];
const facts = { 'attr/transitivity': 'mutaaddi_1', 'attr/verb_form': 'bab/a_i' };
const apply = () => screen.getByRole('button', { name: /^Use this entry:/ });
const undo = () => screen.getByRole('button', { name: 'Undo' });

describe('NotesCard: Use this entry', () => {
  it('previews differences without editing the word, applies once and undoes all facts together', async () => {
    const original = { 'attr/transitivity': 'lazim', 'attr/verb_form': 'bab/a_u' };
    const id = await linkedVerb({ root, facts }, original);
    const preview = screen.getByText(/^Sets:/);
    expect(preview.textContent).toBe(
      'Sets: root ب ي ع · form (ض) · Transitive; replaces: form (ن) · Intransitive.',
    );
    expect(screen.getByText('ب ي ع').lang).toBe('ar');
    expect(screen.getByText(/^Differs/).textContent).toBe(
      'Differs from its entry: form, transitivity.',
    );
    expect(useDoc.getState().doc?.nodes[id]?.attrs).toEqual(original);
    const button = screen.getByRole('button', { name: 'Use this entry: set 3 facts' });
    fireEvent.click(button);
    expect(useDoc.getState().doc?.nodes[id]?.attrs).toEqual({ ...facts, 'attr/root': root });
    expect(screen.getByText('Applied 3 facts')).toBeTruthy();
    expect(screen.getByText('The word has its entry’s facts.')).toBeTruthy();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button);
    expect(useDoc.getState().past).toHaveLength(1);
    fireEvent.click(undo());
    expect(useDoc.getState().doc?.nodes[id]?.attrs).toEqual(original);
    expect(document.activeElement).toBe(button);
    expect(button.hasAttribute('aria-disabled')).toBe(false);
  });

  it('keeps the phone toast while focused and dismisses it after leaving Undo', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }));
    await linkedVerb({ root }, undefined, true);
    const sheet = screen.getByRole('dialog', { name: 'Notes for بَاعَ' });
    expect(sheet.contains(save())).toBe(true);
    expect(screen.getByText(/^Sets:/).textContent).toBe('Sets: root ب ي ع.');
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Use this entry: set 1 fact' }));
    expect(screen.getByText('Applied 1 fact')).toBeTruthy();
    expect(screen.getByRole('status').dataset.place).toBe('bar');
    act(() => undo().focus());
    act(() => vi.advanceTimersByTime(TOAST_HOLD));
    expect(undo()).toBe(document.activeElement);
    act(() => field('English').focus());
    act(() => vi.advanceTimersByTime(TOAST_HOLD));
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.keyDown(field('English'), { key: 'Escape' });
    expect(useUi.getState().notesOpen).toBe(true);
    fireEvent.keyDown(apply(), { key: 'Escape' });
    expect(useUi.getState().notesOpen).toBe(false);
  });

  it('does not undo a later unrelated edit from an older toast', async () => {
    const id = await linkedVerb({ root });
    fireEvent.click(apply());
    act(() => {
      useDoc
        .getState()
        .apply({ op: 'attr.set', target: { node: id }, attr: 'attr/lemma', value: 'باع' });
    });
    fireEvent.click(undo());
    expect(useDoc.getState().doc?.nodes[id]?.attrs).toEqual({
      'attr/root': root,
      'attr/lemma': 'باع',
    });
    expect(document.activeElement).toBe(apply());
  });

  it('does not announce success if the document closed before the facts could be applied', async () => {
    await linkedVerb({ root });
    act(() => useDoc.setState({ doc: null }));
    fireEvent.click(apply());
    expect(screen.queryByRole('status')).toBeNull();
    expect(useDoc.getState().past).toEqual([]);
  });
});
