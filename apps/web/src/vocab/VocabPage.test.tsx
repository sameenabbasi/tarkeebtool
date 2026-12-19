import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { blankEntry } from '@tarkeeb/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, type SeenIn, type VocabRecord } from '../app/api.ts';
import * as breakpoints from '../ui/breakpoints.ts';
import { download } from '../ui/download.ts';
import * as motion from '../ui/motion.ts';
import { VocabPage } from './VocabPage.tsx';

vi.mock('../app/api.ts');
vi.mock('../ui/download.ts');

const seen: SeenIn = {
  sentenceId: 's1',
  nodeId: 'n2',
  position: 1,
  text: 'هذه مدرسة',
  bookSlug: 'reader',
  bookTitle: 'Reader',
  wordIndex: 1,
};
const isms: VocabRecord<'isms'>[] = [
  {
    id: 'school',
    entry: {
      singular: 'مدرسة',
      english: 'school',
      soundPlurals: ['مدرسات'],
      brokenPlurals: ['مدارس'],
      root: ['د', 'ر', 'س'],
      facts: { 'attr/gender': 'muannath', 'attr/wazn': 'mafʿala' },
    },
    seenIn: [seen, { ...seen, sentenceId: 's2', position: 2, wordIndex: null }],
  },
  { id: 'book', entry: blankEntry('ism', 'كتاب'), seenIn: [] },
];
const verbs: VocabRecord<'verbs'>[] = [
  {
    id: 'write',
    entry: {
      past: 'كتب',
      present: 'يكتب',
      masdars: ['كتابة', 'كتب'],
      root: ['ك', 'ت', 'ب'],
      english: 'write',
      facts: { 'attr/verb_form': 'bab/a_u', 'attr/transitivity': 'mutaaddi_1' },
    },
    seenIn: [{ ...seen, text: 'كتب زيد', wordIndex: 0 }],
  },
  {
    id: 'send',
    entry: {
      ...blankEntry('fil', 'أرسل'),
      present: 'يرسل',
      facts: { 'attr/verb_form': 'bab/form_4' },
    },
    seenIn: [],
  },
  { id: 'read', entry: blankEntry('fil', 'قرأ'), seenIn: [] },
];
const particles: VocabRecord<'particles'>[] = [
  {
    id: 'in',
    entry: { particle: 'في', meaning: 'in' },
    seenIn: [{ ...seen, text: 'في البيت', wordIndex: 0 }],
  },
  { id: 'from', entry: { particle: 'من', meaning: 'from' }, seenIn: [] },
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.books).mockResolvedValue([]);
  vi.mocked(api.vocab).mockResolvedValue(isms);
  vi.mocked(api.vocabCounts).mockResolvedValue({ isms: 2, verbs: 3, particles: 2 });
  vi.mocked(api.deleteVocab).mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

function openBank(path = '/vocab/isms') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/vocab/:bank?" element={<VocabPage />} />
          <Route path="/books/reader/1" element={<h1>Reader · Sentence 1</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const search = () => screen.getByRole('searchbox', { name: 'Search the vocab bank' });
const change = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } });
const type = (name: string | RegExp, value: string) =>
  change(screen.getByRole('textbox', { name }), value);
const panel = (word: string) => screen.getByRole('region', { name: `Entry: ${word}` });
const pressEscape = (element: HTMLElement) => fireEvent.keyDown(element, { key: 'Escape' });

describe('opening and searching a bank', () => {
  it('redirects an unknown bank to isms, then loads the bank named by a tab', async () => {
    vi.mocked(api.vocab).mockResolvedValueOnce([]).mockResolvedValue(verbs);
    openBank('/vocab/missing');
    expect(await screen.findByText(/^Nothing here yet/)).toBeTruthy();
    expect(api.vocab).toHaveBeenCalledExactlyOnceWith('isms');
    const tab = await screen.findByRole('tab', { name: /Verbs\s*3/ });
    fireEvent.click(tab);
    expect(await screen.findByRole('region', { name: 'Entry: كتب' })).toBeTruthy();
    expect(api.vocab).toHaveBeenLastCalledWith('verbs');
    expect(document.activeElement).toBe(search());
  });

  it('keeps search usable but export disabled when the default bank fails to load', async () => {
    vi.mocked(api.vocab).mockRejectedValue(new Error('Offline'));
    openBank('/vocab');
    expect(button('Export vocab bank')).toHaveProperty('disabled', true);
    expect(await screen.findByText('Could not load the bank: Offline')).toBeTruthy();
    expect(api.vocab).toHaveBeenCalledWith('isms');
    fireEvent.keyDown(search(), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(search());
    expect(button('Export vocab bank')).toHaveProperty('disabled', true);
  });

  it('filters immediately, exports the entire bank, and restores the selected row on Escape', async () => {
    openBank();
    await screen.findByRole('region', { name: 'Entry: مدرسة' });
    expect(document.activeElement).toBe(search());
    fireEvent.keyDown(search(), { key: 'ArrowDown' });
    const first = button('مدرسة');
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'ArrowUp', ctrlKey: true });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { code: 'KeyK', key: 'k' });
    expect(document.activeElement).toBe(search());
    fireEvent.click(button('كتاب'));
    expect(panel('كتاب')).toBeTruthy();
    change(search(), 'school');
    expect(screen.queryByRole('button', { name: 'كتاب' })).toBeNull();
    fireEvent.click(button('Export vocab bank'));
    expect(download).toHaveBeenCalledWith(
      'vocab-isms.json',
      `${JSON.stringify(isms, null, 2)}\n`,
      'application/json',
    );
    change(search(), 'شجرة');
    expect(screen.getByText('Nothing matches “شجرة”.')).toBeTruthy();
    pressEscape(search());
    expect(search()).toHaveProperty('value', '');
    pressEscape(search());
    expect(document.activeElement).toBe(button('كتاب'));
  });

  it('keeps the panel closed after two Escapes and returns to search if the row is filtered out', async () => {
    openBank();
    const entry = await screen.findByRole('region', { name: 'Entry: مدرسة' });
    const field = within(entry).getByRole('textbox', { name: 'English' });
    field.focus();
    fireEvent.keyDown(field, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(field);
    pressEscape(field);
    expect(document.activeElement).toBe(entry);
    pressEscape(entry);
    expect(document.activeElement).toBe(button('مدرسة'));
    expect(screen.queryByRole('region', { name: /Entry:/ })).toBeNull();
    fireEvent.click(screen.getByRole('cell', { name: 'school' }));
    change(search(), 'كتاب');
    button('Close entry').focus();
    fireEvent.click(button('Close entry'));
    expect(document.activeElement).toBe(search());
  });

  it('links the first occurrence from the row and highlights only located words in the panel', async () => {
    openBank();
    const entry = await screen.findByRole('region', { name: 'Entry: مدرسة' });
    const places = within(entry).getAllByRole('link');
    expect(places.map((link) => link.getAttribute('href'))).toEqual([
      '/books/reader/1',
      '/books/reader/2',
    ]);
    expect(places[0]?.textContent).toContain('هذه مدرسة');
    expect(places[0]?.querySelector('b')?.textContent).toBe('مدرسة');
    expect(places[1]?.querySelector('b')).toBeNull();
    const table = within(screen.getByRole('table'));
    expect(table.getByText('مؤنث').lang).toBe('ar');
    expect(table.getByText('mafʿala').lang).toBe('');
    const link = table.getByRole('link', { name: 'Sentence 1 +1' });
    expect(link.title).toBe('reader · Sentence 1');
    fireEvent.click(link);
    expect(await screen.findByRole('heading', { name: 'Reader · Sentence 1' })).toBeTruthy();
  });
});

describe('adding and editing', () => {
  it('focuses a new ism, returns to Add on close, and selects a saved entry after refreshing', async () => {
    const entry = { ...blankEntry('ism', 'بيت'), root: ['ب', 'ي', 'ت'] };
    let finish!: (saved: { id: string }) => void;
    vi.mocked(api.createVocab).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    openBank();
    await screen.findByRole('region', { name: 'Entry: مدرسة' });
    const add = button('Add ism');
    add.focus();
    fireEvent.click(add);
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /^Singular/ }));
    fireEvent.click(button('Close entry'));
    expect(document.activeElement).toBe(add);
    fireEvent.click(add);
    type(/^Singular/, 'بيت');
    for (const [i, letter] of entry.root.entries()) type(`Root letter ${i + 1}`, letter);
    fireEvent.click(button('Save'));
    expect(await screen.findByRole('button', { name: 'Saving…' })).toHaveProperty('disabled', true);
    expect(api.createVocab).toHaveBeenCalledWith('isms', entry);
    vi.mocked(api.vocab).mockResolvedValue([...isms, { entry, id: 'house', seenIn: [] }]);
    finish({ id: 'house' });
    expect(await screen.findByRole('row', { name: /بيت/, selected: true })).toBeTruthy();
    expect(within(panel('بيت')).queryByRole('textbox', { name: /^Singular/ })).toBeNull();
  });

  it('summarises simple, enhanced and unrecorded verb forms without inventing missing facts', async () => {
    vi.mocked(api.vocab).mockResolvedValue(verbs);
    openBank('/vocab/verbs');
    const entry = await screen.findByRole('region', { name: 'Entry: كتب' });
    expect(entry.textContent).toContain('Simple (ن)');
    expect(entry.textContent).toContain('متعد لمفعول · Transitive');
    expect(entry.textContent).toContain('كتابة، كتب');
    const table = within(screen.getByRole('region', { name: 'Verbs' }));
    expect(table.getByRole('cell', { name: 'ك ت ب' })).toBeTruthy();
    expect(table.getByTitle('نَصَرَ يَنْصُرُ').textContent).toBe('(ن)');
    expect(table.getByRole('link').textContent).toBe('Sentence 1');
    fireEvent.click(button('أرسل'));
    expect(panel('أرسل').textContent).toContain('Enhanced (IV)');
    expect(within(panel('أرسل')).getByText('(IV)').lang).toBe('');
    fireEvent.click(button('قرأ'));
    expect(within(panel('قرأ')).getByText('Not set')).toBeTruthy();
    expect(within(panel('قرأ')).getAllByText('—')).toHaveLength(3);
    expect(within(panel('قرأ')).queryByRole('table')).toBeNull();
  });

  it('preserves verb edits on a failed save, then returns to the updated summary', async () => {
    vi.mocked(api.vocab).mockResolvedValue(verbs);
    vi.mocked(api.updateVocab)
      .mockRejectedValueOnce(new Error('Try again'))
      .mockResolvedValue({ id: 'read' });
    openBank('/vocab/verbs');
    fireEvent.click(await screen.findByRole('button', { name: 'قرأ' }));
    fireEvent.click(button('Edit'));
    type(/^Past/, 'قَرَأَ');
    type(/^Present/, 'يقرأ');
    type(/^Source noun/, 'قراءة');
    fireEvent.click(button('Add another source noun'));
    type(/^Source noun/, ' قراءة ');
    type('English', 'read');
    type('Note', 'aloud');
    fireEvent.click(button('Save'));
    expect((await screen.findByRole('alert')).textContent).toBe('Try again');
    expect(screen.getByDisplayValue('يقرأ')).toBeTruthy();
    const entry = {
      ...blankEntry('fil', 'قَرَأَ'),
      present: 'يقرأ',
      masdars: ['قراءة'],
      english: 'read',
      note: 'aloud',
    };
    vi.mocked(api.vocab).mockResolvedValue([{ id: 'read', entry, seenIn: [] }]);
    fireEvent.click(button('Save'));
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(api.updateVocab).toHaveBeenLastCalledWith('verbs', 'read', entry);
    expect((await screen.findByRole('region', { name: 'Entry: قَرَأَ' })).textContent).toContain(
      'read',
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('moves left through the RTL particle grid and opens a blank particle form', async () => {
    vi.mocked(api.vocab).mockResolvedValue(particles);
    openBank('/vocab/particles');
    await screen.findByRole('region', { name: 'Entry: في' });
    const first = button(/في\s*in\s*Seen in 1 sentence$/);
    const second = button(/من\s*from\s*Seen in 0 sentences$/);
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(second);
    fireEvent.click(second);
    expect(second.getAttribute('aria-pressed')).toBe('true');
    expect(within(panel('من')).getByDisplayValue('from')).toBeTruthy();
    fireEvent.click(button(/^Add particle/));
    expect(panel('New particle')).toBeTruthy();
    type(/^Particle/, 'إلى');
    type('Meaning', 'to');
    expect(within(panel('إلى')).getByDisplayValue('to')).toBeTruthy();
  });
});

describe('phone cards', () => {
  const scroll = vi.fn();
  const original = HTMLElement.prototype.scrollIntoView;
  beforeEach(() => {
    vi.spyOn(breakpoints, 'useCompact').mockReturnValue(true);
    vi.spyOn(breakpoints, 'useTouch').mockReturnValue(true);
    HTMLElement.prototype.scrollIntoView = scroll;
  });
  afterEach(() => {
    if (original) HTMLElement.prototype.scrollIntoView = original;
    else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  });

  it('does not focus search or open an entry until asked; displays facts and opens the chosen card inline', async () => {
    openBank();
    const edit = await screen.findByRole('button', { name: 'Edit مدرسة', expanded: false });
    expect(document.activeElement).not.toBe(search());
    expect(screen.queryByRole('region', { name: /Entry:/ })).toBeNull();
    const cards = within(screen.getByRole('region', { name: 'Isms' }));
    expect(cards.getByText('مدرسات')).toBeTruthy();
    expect(cards.getByText('مدارس')).toBeTruthy();
    expect(cards.getByText('د ر س')).toBeTruthy();
    expect(cards.getByText('مؤنث').lang).toBe('ar');
    expect(cards.getByText('mafʿala').lang).toBe('');
    expect(cards.getByRole('link', { name: 'Sentence 1 +1' })).toBeTruthy();
    fireEvent.click(edit);
    expect(edit.getAttribute('aria-expanded')).toBe('true');
    expect(cards.getByRole('region', { name: 'Entry: مدرسة' })).toBeTruthy();
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
    fireEvent.click(button('Remove from bank'));
    expect(screen.queryByRole('button', { name: 'Edit مدرسة' })).toBeNull();
    fireEvent.click(button('Undo'));
    expect(button('Edit مدرسة').getAttribute('aria-expanded')).toBe('false');
  });

  it('shows the verb’s model beside the course label and omits absent fields', async () => {
    vi.mocked(api.vocab).mockResolvedValue(verbs);
    openBank('/vocab/verbs');
    await screen.findByRole('button', { name: 'Edit كتب' });
    expect(screen.getByText('يكتب')).toBeTruthy();
    expect(screen.getByText('كتابة، كتب')).toBeTruthy();
    expect(screen.getByText('نَصَرَ يَنْصُرُ')).toBeTruthy();
    expect(screen.getByText('(ن)').lang).toBe('ar');
    expect(screen.getAllByText('Form')).toHaveLength(2);
    expect(screen.getAllByText('Present / future')).toHaveLength(2);
    change(search(), 'غيرموجود');
    expect(screen.getByText('Nothing matches “غيرموجود”.')).toBeTruthy();
    fireEvent.click(button('Add verb'));
    expect(within(panel('New verb')).getByRole('textbox', { name: /^Past/ })).toBe(
      document.activeElement,
    );
  });

  it('explains how to fill an empty bank only after it loads', async () => {
    vi.mocked(api.vocab).mockResolvedValue([]);
    openBank();
    expect(screen.queryByText(/^Nothing here yet/)).toBeNull();
    expect(
      await screen.findByText('Nothing here yet. Save a word from Notes in the editor.'),
    ).toBeTruthy();
  });
});

describe('removing entries', () => {
  it('hides the row and decrements the count until Undo restores both without deleting', async () => {
    openBank();
    await screen.findByRole('region', { name: 'Entry: مدرسة' });
    expect(await screen.findByRole('tab', { name: /Isms\s*2/ })).toBeTruthy();
    fireEvent.click(button('Remove from bank'));
    expect(document.activeElement).toBe(search());
    expect(screen.queryByRole('button', { name: 'مدرسة' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Removed مدرسة from the isms');
    expect(screen.getByRole('tab', { name: /Isms\s*1/ })).toBeTruthy();
    fireEvent.click(button('Undo'));
    expect(button('مدرسة')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Isms\s*2/ })).toBeTruthy();
    expect(api.deleteVocab).not.toHaveBeenCalled();
  });

  it('takes a departing particle out of keyboard navigation', async () => {
    vi.mocked(api.vocab).mockResolvedValue(particles);
    openBank('/vocab/particles');
    await screen.findByRole('region', { name: 'Entry: في' });
    const grid = within(screen.getByRole('region', { name: 'Particles' }));
    fireEvent.click(button('Remove from bank'));
    expect(grid.getByText('في').closest('button')?.tabIndex).toBe(-1);
    fireEvent.keyDown(search(), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(button(/^من\s*from/));
    fireEvent.click(button('Undo'));
    expect(button(/^في\s*in/).tabIndex).toBe(0);
  });

  it('skips exit animations with reduced motion and lets the learner dismiss a failed delete', async () => {
    vi.spyOn(motion, 'useReducedMotion').mockReturnValue(true);
    vi.mocked(api.deleteVocab).mockRejectedValue(new Error('Offline'));
    openBank();
    await screen.findByRole('region', { name: 'Entry: مدرسة' });
    fireEvent.click(button('Remove from bank'));
    expect(screen.queryByText('school')).toBeNull();
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(api.deleteVocab).toHaveBeenCalledExactlyOnceWith('isms', 'school');
    expect(await screen.findByText('Could not remove the entry: Offline')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'مدرسة' })).toBeTruthy();
    fireEvent.click(button('Dismiss'));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
