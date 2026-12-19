import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { rememberSentence } from '../app/lastSentence.ts';
import type { Deploy } from './deploys.ts';
import { markSeen, seenId } from './seen.ts';
import { WhatsNewPage } from './WhatsNewPage.tsx';

const deploys = vi.hoisted((): Deploy[] => []);
vi.mock('./deploys.ts', () => ({ DEPLOYS: deploys }));

const newest: Deploy = {
  id: '2026-12-02',
  date: '2026-12-02',
  title: 'New terms',
  changes: [{ kind: 'added', text: 'Choose حَرْف جر or فاعل.' }],
};
const open = () =>
  render(
    <MemoryRouter>
      <WhatsNewPage />
    </MemoryRouter>,
  );
afterEach(() => {
  deploys.length = 0;
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('keeps the New pill for this visit, not the next, and isolates Arabic runs in change text', () => {
  const older: Deploy = {
    id: '2026-11-30',
    date: '2026-11-30',
    title: 'Earlier',
    changes: [{ kind: 'fixed', text: 'Navigation' }],
  };
  deploys.push(newest, older);
  markSeen(older.id);
  const { unmount } = open();
  expect(screen.getByRole('link', { name: 'Back to the library' }).getAttribute('href')).toBe('/');
  const card = within(screen.getByRole('region', { name: newest.title }));
  expect(screen.getAllByText('New')).toEqual([card.getByText('New')]);
  expect(card.getByText('2 December 2026').getAttribute('datetime')).toBe(newest.date);
  expect(card.getByText('Added')).toBeTruthy();
  expect(card.getByRole('listitem').textContent).toContain('Choose حَرْف جر or فاعل.');
  for (const phrase of ['حَرْف جر', 'فاعل']) {
    expect(card.getByText(phrase)).toMatchObject({ lang: 'ar', dir: 'rtl' });
  }
  expect(seenId()).toBe(newest.id);
  unmount();
  open();
  expect(screen.queryByText('New')).toBeNull();
});

it('names the book beside the link back to the last sentence', () => {
  const href = '/books/reader/3';
  rememberSentence({ href, position: 3, bookTitle: 'القراءة' });
  open();
  const header = within(screen.getByRole('banner'));
  expect(header.getByRole('link', { name: 'Back to sentence 3' }).getAttribute('href')).toBe(href);
  expect(header.getByText('القراءة').dir).toBe('auto');
});

it('does not overwrite the last visit when no updates are listed', () => {
  markSeen(newest.id);
  open();
  expect(screen.queryByRole('region')).toBeNull();
  expect(seenId()).toBe(newest.id);
});

it('shows changes as new on each visit without storage', () => {
  deploys.push(newest);
  vi.stubGlobal('localStorage', undefined);
  const { unmount } = open();
  expect(screen.getByText('New')).toBeTruthy();
  expect(seenId()).toBeNull();
  unmount();
  open();
  expect(screen.getByText('New')).toBeTruthy();
});
