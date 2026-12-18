import * as core from '@tarkeeb/core';
import { type AttrValue, newDoc, sighaPronoun } from '@tarkeeb/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettings } from '../../app/settings.ts';
import { DUR, ROW_EXIT } from '../../ui/motion.ts';
import { currentView, loadDoc, undo, useDoc, useView } from '../store.ts';
import { PartSections } from './PartSections.tsx';
import { storedOpen, storeOpen } from './sections.ts';

function Fields({ id, compact }: { id: string; compact: boolean }) {
  const view = useView();
  const node = view?.doc.nodes[id];
  return view && node?.kind === 'leaf' ? (
    <PartSections node={node} view={view} compact={compact} />
  ) : null;
}

function show(wordClass: string, attrs?: Record<string, AttrValue>, compact = false) {
  const doc = newDoc('موسى');
  const part = Object.values(doc.nodes).find((n) => n.kind === 'leaf');
  if (!part) throw new Error('no part');
  part.wordClass = wordClass;
  part.attrs = attrs;
  loadDoc(null, doc);
  const rendered = render(<Fields id={part.id} compact={compact} />);
  return { ...rendered, id: part.id, facts: () => useDoc.getState().doc?.nodes[part.id]?.attrs };
}

const change = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const letter = (n: number) => screen.getByLabelText(`Root letter ${n}`) as HTMLInputElement;
const frame = () => act(() => vi.advanceTimersToNextFrame());

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  useSettings.setState(useSettings.getInitialState());
});

describe('Inspector disclosures', () => {
  it('opens the dictionary on demand, keeps the choice across words, and makes closing fields inert before removing them', () => {
    const first = show('class/ism');
    expect(button(/Dictionary/).getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('Root letter 1')).toBeNull();
    fireEvent.click(button(/Dictionary/));
    frame();
    expect(letter(1).value).toBe('');
    expect(storedOpen('mujam')).toBe(true);
    first.unmount();
    show('class/fiil');
    expect(button(/Dictionary/).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button(/Dictionary/));
    expect(storedOpen('mujam')).toBe(false);
    expect(letter(1).closest('[inert]')).not.toBeNull();
    act(() => vi.advanceTimersByTime(ROW_EXIT));
    expect(screen.queryByLabelText('Root letter 1')).toBeNull();
  });

  it('opens a recorded dictionary even if previously shut, and skips exit delays with reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    storeOpen('mujam', false);
    storeOpen('sarf', false);
    show('class/ism', { 'attr/lemma': 'كتاب' });
    expect(screen.getByDisplayValue('كتاب')).toBeTruthy();
    expect(screen.queryByRole('region', { name: /Sarf/ })).toBeNull();
    fireEvent.click(button(/Dictionary/));
    expect(screen.queryByDisplayValue('كتاب')).toBeNull();
  });

  it('keeps disclosures usable in private mode and names even an empty Arabic-only section', () => {
    vi.stubGlobal('localStorage', {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
    });
    vi.spyOn(core, 'attributeGroups').mockReturnValue([{ id: 'empty', ar: 'فارغ' }]);
    show('class/harf');
    const region = screen.getByRole('region', { name: 'فارغ' });
    expect(region.textContent).toContain('Nothing to record here for this class.');
    fireEvent.click(button('فارغ'));
    expect(button('فارغ').getAttribute('aria-expanded')).toBe('false');
  });
});

describe('recording dictionary facts', () => {
  it('commits trimmed text on Enter or blur, not ordinary keys or a second blur, and follows undo', () => {
    const { facts } = show('class/ism', { 'attr/lemma': 'كتب' });
    const lemma = screen.getByRole('textbox', { name: /dictionary form/ }) as HTMLInputElement;
    change(lemma, '  كتاب  ');
    fireEvent.keyDown(lemma, { key: 'ArrowLeft' });
    expect(facts()?.['attr/lemma']).toBe('كتب');
    expect(fireEvent.keyDown(lemma, { key: 'Enter' })).toBe(false);
    fireEvent.blur(lemma);
    expect(facts()?.['attr/lemma']).toBe('كتاب');
    expect(useDoc.getState().past).toHaveLength(1);
    change(lemma, ' ');
    fireEvent.blur(lemma);
    expect(facts()?.['attr/lemma']).toBeUndefined();
    act(undo);
    expect(lemma.value).toBe('كتاب');
  });

  it('advances through the root, committing the letters together and trimming unused boxes', () => {
    storeOpen('mujam', true);
    const { facts } = show('class/ism');
    letter(1).focus();
    change(letter(1), ' ك ');
    expect(document.activeElement).toBe(letter(2));
    change(letter(2), 'ت');
    change(letter(3), 'ب');
    fireEvent.keyDown(letter(3), { key: 'Tab' });
    expect(useDoc.getState().past).toHaveLength(0);
    fireEvent.keyDown(letter(3), { key: 'Enter' });
    expect(facts()?.['attr/root']).toEqual(['ك', 'ت', 'ب']);
    letter(3).blur();
    expect(useDoc.getState().past).toHaveLength(1);
    fireEvent.click(button('Add a root letter'));
    frame();
    expect(document.activeElement).toBe(letter(4));
    change(letter(4), 'ل');
    fireEvent.click(button('Add a root letter'));
    frame();
    expect(document.activeElement).toBe(letter(5));
    expect(screen.queryByRole('button', { name: 'Add a root letter' })).toBeNull();
    fireEvent.blur(letter(5));
    expect(facts()?.['attr/root']).toEqual(['ك', 'ت', 'ب', 'ل']);
    act(undo);
    expect(screen.queryByLabelText('Root letter 4')).toBeNull();
    for (const i of [1, 2, 3]) change(letter(i), '');
    fireEvent.blur(letter(3));
    expect(facts()?.['attr/root']).toBeUndefined();
  });

  it('reads older string roots, list text and recorded values no longer offered for this class', () => {
    show('class/ism', {
      'attr/root': 'كتب',
      'attr/lemma': ['أبو', 'بكر'],
      'attr/ending': 'mutall_alif',
    });
    expect([1, 2, 3].map((i) => letter(i).value)).toEqual(['ك', 'ت', 'ب']);
    expect(screen.getByDisplayValue('أبو بكر')).toBeTruthy();
    const ending = screen.getByRole('combobox', { name: /kind of last letter/ });
    expect(within(ending).getByRole('option', { selected: true }).textContent).toContain('يسعى');
  });
});

describe('facts available for this class', () => {
  it('offers a grouped cause for a diptote, keeps a recorded cause, and retires an empty one', () => {
    const { facts } = show('class/ism');
    const sarf = screen.getByRole('combobox', { name: /triptote or diptote/ });
    expect(screen.queryByRole('combobox', { name: /why it is a diptote/ })).toBeNull();
    change(sarf, 'mamnu');
    const cause = screen.getByRole('combobox', { name: /why it is a diptote/ });
    expect(within(cause).getAllByRole('group')).toHaveLength(3);
    change(cause, 'alif_tanith_maqsura');
    change(sarf, 'munsarif');
    expect(facts()?.['attr/mani_sarf']).toBe('alif_tanith_maqsura');
    expect(cause.closest('[inert]')).toBeNull();
    change(cause, '');
    const retiring = screen.getByRole('combobox', { name: /why it is a diptote/ });
    expect(retiring.closest('[inert]')).not.toBeNull();
    act(() => vi.advanceTimersByTime(DUR.fast));
    expect(retiring.isConnected).toBe(false);
  });

  it('shows a stale fact apart from a deprecated one, and clears each independently', () => {
    const { facts } = show('class/fiil', { 'attr/tense': 'madi', 'attr/sarf': 'mamnu' });
    expect(screen.getByText(/No longer asked: now recorded as فعل ماض/)).toBeTruthy();
    const stale = screen.getByRole('list', { name: 'Not for this class' });
    expect(stale.textContent).toContain('Diptote');
    fireEvent.click(within(stale).getByRole('button'));
    expect(facts()).toEqual({ 'attr/tense': 'madi' });
    fireEvent.click(button(/Clear زمن الفعل/));
    expect(facts()?.['attr/tense']).toBeUndefined();
  });

  it('records and clears a grid cell and its verb pronoun in single undo steps', () => {
    const { id, facts } = show('class/fiil', undefined, true);
    const cell = screen.getByRole('gridcell', { name: /^#3,/ });
    fireEvent.click(cell);
    expect(facts()).toMatchObject({
      'attr/person': 'ghaib',
      'attr/gender': 'mudhakkar',
      'attr/number': 'jam',
    });
    const view = currentView();
    if (!view) throw new Error('no view');
    expect(sighaPronoun(view, id)).toBeDefined();
    expect(cell.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(cell);
    expect(facts()?.['attr/person']).toBeUndefined();
    expect(useDoc.getState().past).toHaveLength(2);
    act(undo);
    expect(cell.getAttribute('aria-selected')).toBe('true');
  });

  it('does not clear a recorded cell or its pronoun for a lone zero or a missing cell definition', () => {
    const { id, facts } = show('class/fiil');
    const cell = screen.getByRole('gridcell', { name: /^#3,/ });
    fireEvent.click(cell);
    const selected = facts();
    fireEvent.keyDown(cell, { key: '0', code: 'Digit0' });
    expect(facts()).toEqual(selected);
    vi.spyOn(core, 'sighaCells').mockReturnValue([]);
    fireEvent.click(screen.getByRole('gridcell', { name: /^#2,/ }));
    const view = currentView();
    if (!view) throw new Error('no view');
    expect(sighaPronoun(view, id)?.text).toBe('هُمْ');
    expect(facts()).toEqual(selected);
    expect(useDoc.getState().past).toHaveLength(1);
  });

  it('ignores grid edits when the document is no longer open', () => {
    const { unmount } = show('class/fiil');
    const view = currentView();
    const node = view && Object.values(view.doc.nodes).find((n) => n.kind === 'leaf');
    if (!node || !view) throw new Error('no word');
    unmount();
    useDoc.setState({ doc: null });
    render(<PartSections view={view} node={node} />);
    fireEvent.click(screen.getByRole('gridcell', { name: /^#3,/ }));
    expect(useDoc.getState().past).toHaveLength(0);
  });
});

describe('opt-in sign suggestions', () => {
  it('offers the hidden vowel only when enabled and commits only the missing facts in one undo step', () => {
    const { facts } = show('class/alam', {
      'attr/number': 'mufrad',
      'attr/sarf': 'mamnu',
      'attr/ending': 'maqsur',
      'attr/inflection_state': 'rafa',
      'attr/irab_sign': 'damma',
    });
    expect(screen.queryByText(/Suggested:/)).toBeNull();
    act(() => useSettings.setState({ suggestions: true }));
    expect(screen.getByText(/Suggested:/).textContent).toContain('الضمة');
    expect(facts()?.['attr/inflection_kind']).toBeUndefined();
    fireEvent.click(button('Use'));
    expect(screen.queryByText(/Suggested:/)).toBeNull();
    expect(facts()).toMatchObject({
      'attr/inflection_kind': 'muqaddar',
      'attr/sign_place': 'alif',
      'attr/taqdir_reason': 'taadhdhur',
    });
    act(undo);
    expect(facts()?.['attr/irab_sign']).toBe('damma');
    expect(facts()?.['attr/inflection_kind']).toBeUndefined();
    expect(button('Use')).toBeTruthy();
  });

  it('omits missing details if a suggestion lacks a matching declension or place', () => {
    vi.spyOn(core, 'signSuggestion').mockReturnValue({ sign: 'damma', kind: 'muqaddar' });
    vi.spyOn(core, 'declensionOf').mockReturnValue(undefined);
    useSettings.setState({ suggestions: true });
    const { facts } = show('class/ism');
    expect(screen.getByText(/Suggested:/).textContent).not.toContain('(');
    fireEvent.click(button('Use'));
    expect(facts()).toEqual({ 'attr/irab_sign': 'damma', 'attr/inflection_kind': 'muqaddar' });
  });
});
