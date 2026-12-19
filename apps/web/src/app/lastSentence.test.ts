import { afterEach, expect, it, vi } from 'vitest';
import { backTarget, forgetSentence, lastSentence, rememberSentence } from './lastSentence.ts';

const book = { href: '/books/example/15', position: 15, bookTitle: 'Example' };
const library = { href: '/', label: 'Back to the library', bookTitle: 'Tarkeeb' };

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('returns to the section-relative sentence, unless the page was opened from the Library', () => {
  expect(backTarget(null)).toEqual(library);
  rememberSentence(book);
  expect(backTarget(null).label).toBe('Back to sentence 15');
  rememberSentence({ ...book, title: 'Sentence 2' });
  expect(backTarget({ from: 'editor' })).toEqual({
    href: book.href,
    label: 'Back to sentence 2',
    bookTitle: book.bookTitle,
  });
  expect(backTarget({ from: 'library' })).toEqual(library);
  forgetSentence();
  expect(lastSentence()).toBeNull();
});

it('falls back to the Library if storage is corrupt or unavailable', () => {
  localStorage.setItem('tarkeeb:last-sentence', '{');
  expect(backTarget(null)).toEqual(library);
  vi.stubGlobal('localStorage', undefined);
  rememberSentence(book);
  expect(backTarget(null)).toEqual(library);
  expect(forgetSentence).not.toThrow();
});
