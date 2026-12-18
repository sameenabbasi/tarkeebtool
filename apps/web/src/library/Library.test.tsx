import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type BookContents, DEFAULT_NAMES } from '@tarkeeb/core';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { type ReactNode, StrictMode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, type BookSummary } from '../app/api.ts';
import * as auth from '../app/auth.ts';
import { MEDIA } from '../ui/breakpoints.ts';
import { DEPLOYS } from '../whats-new/deploys.ts';
import { markSeen } from '../whats-new/seen.ts';
import { initialOf, percentDone, statusText, tally, usePlaceOf } from './books.ts';
import { ContentsPanel } from './ContentsPanel.tsx';
import { LibraryPage } from './LibraryPage.tsx';
import { ProgressBar } from './ProgressBar.tsx';

vi.mock('../app/api.ts');

const primer: BookSummary = {
  id: '1',
  slug: 'primer',
  title: 'A Primer',
  titleAr: null,
  shortTitle: 'Primer',
  author: null,
  sortOrder: 1,
  contents: null,
  sentenceCount: 2,
  doneCount: 0,
  startedCount: 0,
  firstUnfinished: 1,
  position: null,
  readAt: null,
};

const contents: BookContents = {
  names: { ...DEFAULT_NAMES, sentence: { one: 'line', many: 'lines' } },
  total: 5,
  chapters: [
    {
      key: 'opening',
      num: '1',
      title: 'Ibrahim',
      titleAr: 'إبراهيم',
      from: 1,
      to: 4,
      sections: [
        { key: 'intro', num: null, title: 'Preface', titleAr: null, from: 1, to: 1 },
        { key: 'main', num: '1.1', title: null, titleAr: 'البيت', from: 2, to: 4 },
      ],
    },
    { key: 'end', num: null, title: null, titleAr: 'يوسف', from: 5, to: 5, sections: [] },
  ],
};
const stories: BookSummary = {
  id: '2',
  slug: 'stories',
  title: null,
  titleAr: 'قصص',
  shortTitle: 'Stories',
  author: 'A. Writer',
  sortOrder: 2,
  contents,
  sentenceCount: contents.total,
  doneCount: 1,
  startedCount: 1,
  firstUnfinished: 1,
  position: 3,
  readAt: '2026-02-01',
};
const collection: BookSummary = {
  ...stories,
  sentenceCount: 16,
  contents: {
    ...contents,
    total: 16,
    chapters: [
      ...contents.chapters,
      ...Array.from({ length: 11 }, (_, i) => ({
        key: `story-${i}`,
        num: String(i + 3),
        title: `Story ${i + 3}`,
        titleAr: null,
        from: i + 6,
        to: i + 6,
        sections: [],
      })),
    ],
  },
};

function media(...matches: string[]) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matches.includes(query),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

let client: QueryClient;
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  vi.mocked(api.books).mockResolvedValue([primer, stories]);
  vi.mocked(api.progress).mockImplementation(async (slug) => ({
    statuses:
      slug === 'stories'
        ? ['not_started', 'complete', 'in_progress', 'not_started', 'not_started']
        : ['not_started', 'not_started'],
  }));
  vi.mocked(api.sentence).mockImplementation(async (slug, position) => {
    const book = slug === 'stories' ? stories : primer;
    return {
      book,
      total: book.sentenceCount,
      sentence: { id: 's', position, text: 'هذا بيت', reference: null },
    };
  });
  vi.mocked(api.me).mockResolvedValue({ user: { id: 'u', username: 'learner' } });
  vi.mocked(api.vocabCounts).mockResolvedValue({ isms: 0, verbs: 3, particles: 7 });
});

afterEach(() => {
  client.clear();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function show(element: ReactNode) {
  const router = createMemoryRouter([{ path: '*', element }]);
  render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
  return router;
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const link = (name: string | RegExp) => screen.getByRole('link', { name });
const tab = (name: string) => screen.getByRole('tab', { name });
const key = (target: Element, key: string, code = key) => fireEvent.keyDown(target, { key, code });

describe('book labels and progress', () => {
  it('numbers locally once the contents arrive, retaining the fallback for a missing book', async () => {
    const { result } = renderHook(usePlaceOf, {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    expect(result.current('stories', 3)).toEqual({ label: 'stories', title: 'Sentence 3' });
    await waitFor(() =>
      expect(result.current('stories', 3)).toEqual({ label: 'Stories 1.1', title: 'Line 2' }),
    );
    expect(result.current('absent', 4)).toEqual({ label: 'absent', title: 'Sentence 4' });
  });

  it('uses the first trimmed letter of the Arabic title, English title or slug', () => {
    expect(initialOf({ ...primer, titleAr: '  قصص' })).toBe('ق');
    expect(initialOf(primer)).toBe('A');
    expect(initialOf({ ...primer, title: null })).toBe('p');
    expect(initialOf({ ...primer, title: '  ' })).toBe('');
  });

  it('counts inclusive spans separately from whole-book progress and handles empty books', () => {
    expect(tally(['complete', 'in_progress', 'not_started', 'complete'], 2, 4)).toEqual({
      done: 1,
      started: 1,
      total: 3,
    });
    expect(percentDone({ ...stories, sentenceCount: 6 })).toBe(17);
    const empty = { ...primer, sentenceCount: 0 };
    expect(percentDone(empty)).toBe(0);
    expect(statusText(empty)).toBe('Not started');
  });

  it('fills the bar to the stated percentage without repeating the adjacent text to screen readers', () => {
    const { container, rerender } = render(<ProgressBar percent={20} />);
    const fill = () => container.querySelector<HTMLElement>('[aria-hidden="true"] > span');
    expect(fill()?.style.width).toBe('20%');
    rerender(<ProgressBar small percent={100} />);
    expect(fill()?.style.width).toBe('100%');
  });
});

describe('LibraryPage', () => {
  it('offers a new reader the first sentence and links to the banks with saved counts', async () => {
    vi.mocked(api.books).mockResolvedValue([primer]);
    const router = show(<LibraryPage />);
    expect(screen.getAllByText('–')).toHaveLength(3);
    expect(link(/What’s new.*\(new changes\)/).getAttribute('href')).toBe('/whats-new');
    expect(link('Grammar map').getAttribute('href')).toBe('/grammar');
    await screen.findByRole('heading', { name: 'Welcome' });
    expect(screen.getByText('1 book')).toBeTruthy();
    expect(screen.getByText('Start here')).toBeTruthy();
    expect(link('Start').getAttribute('href')).toBe('/books/primer/1');
    expect(link(/A Primer.*Not started/).getAttribute('href')).toBe('/books/primer/1');
    expect(screen.getByText('0 of 2 sentences done')).toBeTruthy();
    expect(await screen.findByText('Sentence 1 · not started')).toBeTruthy();
    expect(link(/Isms.*0.*entries/).getAttribute('href')).toBe('/vocab/isms');
    expect(link(/Particles.*7.*entries/).getAttribute('href')).toBe('/vocab/particles');
    fireEvent.click(link(/Verbs.*3.*entries/));
    expect(router.state.location).toMatchObject({
      pathname: '/vocab/verbs',
      state: { from: 'library' },
    });
  });

  it('continues the most recently read book at its saved place, not the first unfinished line', async () => {
    const newest = DEPLOYS[0];
    expect.assert(newest);
    markSeen(newest.id);
    vi.mocked(api.books).mockResolvedValue([
      { ...primer, position: 2, readAt: '2026-01-31', doneCount: 2, firstUnfinished: null },
      stories,
      { ...primer, slug: 'extra', title: null, shortTitle: 'Extra', startedCount: 1 },
    ]);
    show(<LibraryPage />);
    const card = within(await screen.findByRole('region', { name: 'Continue reading' }));
    expect(await card.findByText('Line 2 · started')).toBeTruthy();
    expect((await card.findByText('هذا بيت')).dir).toBe('rtl');
    expect(card.getByText('قصص').lang).toBe('ar');
    expect(card.getByText('1 of 5 lines done')).toBeTruthy();
    expect(link('Continue').getAttribute('href')).toBe('/books/stories/3');
    expect(api.sentence).toHaveBeenCalledWith('stories', 3);
    expect(screen.getByText('3 books')).toBeTruthy();
    expect(link(/A Primer.*Complete/).getAttribute('href')).toBe('/books/primer/2');
    expect(link(/قصص.*A. Writer.*1 of 5 done/).getAttribute('href')).toBe('/books/stories/3');
    expect(within(link(/Started/)).getByText('Extra')).toBeTruthy();
    expect(link('What’s new')).toBeTruthy();
  });

  it('previews a completed sentence even when the next sentence is unfinished', async () => {
    vi.mocked(api.books).mockResolvedValue([{ ...stories, position: 2 }]);
    show(<LibraryPage />);
    expect(await screen.findByText('Line 1 · complete')).toBeTruthy();
    expect(link('Continue').getAttribute('href')).toBe('/books/stories/2');
  });

  it('explains an empty library without requesting a preview', async () => {
    vi.mocked(api.books).mockResolvedValue([]);
    show(<LibraryPage />);
    expect(await screen.findByText(/No books yet/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Books' })).toBeNull();
    expect(api.progress).not.toHaveBeenCalled();
    expect(api.sentence).not.toHaveBeenCalled();
  });

  it('keeps the account menu usable when the books fail to load', async () => {
    vi.mocked(api.books).mockRejectedValue(new Error('offline'));
    const signOut = vi.spyOn(auth, 'signOut').mockResolvedValue();
    show(<LibraryPage />);
    await screen.findByText('Could not load the books: offline');
    const opener = button('Account');
    fireEvent.click(opener);
    expect(
      await within(screen.getByRole('dialog', { name: 'Account' })).findByText('learner'),
    ).toBeTruthy();
    expect(document.activeElement).toBe(button('Sign out'));
    key(button('Sign out'), 'Escape');
    expect(document.activeElement).toBe(opener);
    expect(opener.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(opener);
    fireEvent.click(button('Sign out'));
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('toggles the account dialog once per press, closing immediately with reduced motion', async () => {
    media(MEDIA.reducedMotion);
    show(<LibraryPage />);
    const opener = button('Account');
    fireEvent.click(opener);
    await screen.findByText('learner');
    fireEvent.pointerDown(opener);
    expect(opener.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(opener);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

function openPanel(slug = 'stories', position = 3) {
  const onClose = vi.fn();
  render(<button type="button">Book title</button>);
  const anchor = button('Book title');
  const router = show(
    <ContentsPanel
      anchor={anchor}
      slug={slug}
      position={position}
      state="enter"
      onClose={onClose}
    />,
  );
  return { onClose, anchor, router };
}

describe('ContentsPanel', () => {
  it('shows loading and failure in the panel and closes only on an outside press or Escape', async () => {
    vi.mocked(api.books).mockRejectedValue(new Error('offline'));
    const { anchor, onClose } = openPanel();
    expect(screen.getByText('Loading…')).toBeTruthy();
    await screen.findByText('Could not load the books: offline');
    fireEvent.pointerDown(anchor);
    fireEvent.pointerDown(tab('Contents'));
    const vocab = link('Vocab bank');
    expect(vocab.getAttribute('href')).toBe('/vocab/isms');
    expect(link('Library').getAttribute('href')).toBe('/');
    vocab.focus();
    key(vocab, 'Tab');
    expect(document.activeElement).toBe(tab('Contents'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledOnce();
    key(document.body, 'Escape');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('opens the section in the editor, counts done lines, and keeps one visible square tabbable', async () => {
    openPanel();
    const here = await screen.findByRole('button', { name: 'Line 2, started, where you are' });
    expect(document.activeElement).toBe(here);
    expect(here.getAttribute('aria-current')).toBe('location');
    expect(here.tabIndex).toBe(0);
    const chapter = button(/Ibrahim.*1\/4/);
    const section = button(/البيت.*1\/3/);
    const intro = button(/Preface/);
    expect(chapter.getAttribute('aria-expanded')).toBe('true');
    expect(intro.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(intro);
    fireEvent.click(section);
    expect(within(section).getByText('Here')).toBeTruthy();
    expect(here.tabIndex).toBe(-1);
    const [first] = screen.getAllByLabelText('Line 1, not started');
    expect(first?.tabIndex).toBe(0);
    fireEvent.click(chapter);
    expect(within(chapter).getByText('Here')).toBeTruthy();
    expect(first?.tabIndex).toBe(-1);
    key(chapter, 'End');
    expect(document.activeElement).toBe(button(/يوسف/));
    fireEvent.click(chapter);
    fireEvent.click(section);
    expect(here.tabIndex).toBe(0);
  });

  it('moves across open squares and rows, leaving unrelated keys alone, then opens the absolute book position', async () => {
    media(MEDIA.reducedMotion);
    const { router, onClose } = openPanel();
    const here = await screen.findByLabelText('Line 2, started, where you are');
    const first = button('Line 1, done');
    const last = button('Line 3, not started');
    const section = button(/البيت/);
    const next = button(/يوسف/);
    expect(fireEvent.keyDown(here, { key: 'Home', ctrlKey: true })).toBe(true);
    expect(key(here, 'Enter')).toBe(true);
    expect(key(screen.getByText('البيت'), 'Home')).toBe(true);
    expect(document.activeElement).toBe(here);
    // Two columns: the last square is directly below the first.
    vi.spyOn(first, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 44, 44));
    vi.spyOn(here, 'getBoundingClientRect').mockReturnValue(new DOMRect(44, 0, 44, 44));
    vi.spyOn(last, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 44, 44, 44));
    key(here, 'h', 'KeyH');
    expect(document.activeElement).toBe(first);
    key(first, 'ArrowDown');
    expect(document.activeElement).toBe(last);
    key(last, 'ArrowUp');
    expect(document.activeElement).toBe(first);
    key(first, 'ArrowUp');
    expect(document.activeElement).toBe(section);
    expect(key(section, 'ArrowRight')).toBe(true);
    key(section, 'k', 'KeyK');
    expect(document.activeElement).toBe(button(/Preface/));
    key(button(/Preface/), 'ArrowDown');
    expect(document.activeElement).toBe(section);
    key(section, 'End');
    expect(document.activeElement).toBe(last);
    key(last, 'ArrowDown');
    expect(document.activeElement).toBe(next);
    expect(key(next, 'ArrowDown')).toBe(true);
    key(next, 'Home');
    expect(document.activeElement).toBe(first);
    key(first, 'l', 'KeyL');
    expect(here.tabIndex).toBe(0);
    fireEvent.click(last);
    expect(onClose).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe('/books/stories/4');
  });

  it('groups long unchaptered books into runs and opens the one containing the current sentence', async () => {
    vi.mocked(api.books).mockResolvedValue([{ ...primer, sentenceCount: 61 }]);
    openPanel('primer', 23);
    const here = await screen.findByLabelText('Sentence 3, not started, where you are');
    expect(document.activeElement).toBe(here);
    expect(button(/Sentences 1–20/).getAttribute('aria-expanded')).toBe('false');
    expect(button(/Sentences 21–40/).getAttribute('aria-expanded')).toBe('true');
    expect(button(/Sentences 61–61/).getAttribute('aria-expanded')).toBe('false');
  });

  it('filters a long collection by transliteration, explaining a miss and moving down to the first match', async () => {
    vi.mocked(api.books).mockResolvedValue([collection]);
    openPanel();
    const search = await screen.findByRole('searchbox', { name: 'Filter chapters' });
    expect(document.activeElement).toBe(search);
    fireEvent.change(search, { target: { value: 'mbtda' } });
    expect(screen.getByText('No chapter matches “mbtda”. Read as مبتدا.')).toBeTruthy();
    expect(key(search, 'ArrowDown')).toBe(true);
    fireEvent.change(search, { target: { value: 'ysf' } });
    expect(screen.queryByText('Ibrahim')).toBeNull();
    expect(key(search, 'ArrowLeft')).toBe(true);
    expect(document.activeElement).toBe(search);
    key(search, 'ArrowDown');
    expect(document.activeElement).toBe(button(/يوسف/));
  });

  it('uses a modal on a touch phone and does not raise the keyboard by focusing the filter', async () => {
    media(MEDIA.touch, MEDIA.compact);
    vi.mocked(api.books).mockResolvedValue([collection]);
    const { onClose } = openPanel();
    const sheet = screen.getByRole('dialog', { name: 'Contents' });
    expect(sheet.getAttribute('aria-modal')).toBe('true');
    expect(within(sheet).getByText('Where you are')).toBeTruthy();
    await screen.findByText('Stories · where you are');
    expect(document.activeElement).toBe(screen.getByLabelText(/where you are/));
    expect(screen.getByRole('searchbox')).toBeTruthy();
    fireEvent.pointerDown(document.body, { pointerType: 'touch' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(button('Close'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('moves the books tab stop from the reading book and previews a new book before starting it', async () => {
    media(MEDIA.reducedMotion);
    const { router, onClose } = openPanel();
    await screen.findByLabelText('Line 2, started, where you are');
    fireEvent.click(tab('Books'));
    const reading = button(/Reading/);
    const other = button(/A Primer/);
    expect(reading.tabIndex).toBe(0);
    expect(other.tabIndex).toBe(-1);
    expect(key(reading, 'ArrowLeft')).toBe(true);
    key(reading, 'Home');
    expect(document.activeElement).toBe(other);
    expect(other.tabIndex).toBe(0);
    expect(reading.tabIndex).toBe(-1);
    fireEvent.click(other);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByLabelText(/where you are/)).toBeNull();
    expect(document.activeElement).toBe(button('Sentence 1, not started'));
    fireEvent.click(button('Start at Primer · Sentence 1'));
    expect(onClose).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe('/books/primer/1');
  });

  it('lets the learner recover from a missing book and preview the saved place after the tab transition', async () => {
    openPanel('missing', 1);
    await screen.findByText('This book is no longer in the Library.');
    fireEvent.click(tab('Contents'));
    fireEvent.click(tab('Books'));
    expect(tab('Books').getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('A Primer')).toBeNull();
    const other = await screen.findByRole('button', { name: /قصص/ });
    expect(button(/A Primer/).tabIndex).toBe(0);
    fireEvent.click(other);
    await screen.findByRole('button', { name: 'Continue at Stories 1.1 · Line 2' });
    const section = button(/البيت/);
    expect(section.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(section);
    expect(within(section).queryByText('Here')).toBeNull();
  });

  it('does not steal keyboard focus when switching back via the Contents tab', async () => {
    media(MEDIA.reducedMotion);
    openPanel();
    await screen.findByText('Ibrahim');
    fireEvent.click(tab('Books'));
    const back = tab('Contents');
    act(() => back.focus());
    fireEvent.click(back);
    expect(screen.getByText('Ibrahim')).toBeTruthy();
    expect(document.activeElement).toBe(back);
  });
});
