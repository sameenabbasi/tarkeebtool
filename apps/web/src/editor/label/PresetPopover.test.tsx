import { makeView, newDoc, partsInOrder } from '@tarkeeb/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { currentView, loadDoc, useDoc, useUi } from '../store.ts';
import { PresetPopover } from './PresetPopover.tsx';

const doc = newDoc('يا زيد');
const view = makeView(doc);
const picks = partsInOrder(view).map((part) => part.id);
const first = picks.slice(0, 1);

function open(ids: string[]) {
  loadDoc(null, doc);
  useUi.setState({ mode: 'visual', picked: ids, popover: { kind: 'preset' } });
  render(<PresetPopover view={view} picks={ids} />);
}

afterEach(() => {
  useUi.setState(useUi.getInitialState());
  useDoc.setState(useDoc.getInitialState());
});

it('puts presets for the picked count first and refuses disabled choices', () => {
  open(first);
  const warning = screen.getByRole('option', { name: 'التحذير', selected: true });
  expect(screen.getAllByRole('option')[0]).toBe(warning);
  expect(warning.title).toBe('1 part, in reading order');
  const other = screen.getByRole('option', { name: /^الاشتغال/ });
  expect(other.title).toContain('2 parts, in reading order · زيدا ضربته');
  expect(other.getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(other);
  expect(useDoc.getState().past).toHaveLength(0);
  expect(useUi.getState().popover).toEqual({ kind: 'preset' });
});

it('applies a searched preset in reading order, implied word included, in one undo step', () => {
  open(picks);
  expect(screen.getByText('يا · زيد')).toBeTruthy();
  const field = screen.getByRole('combobox', { name: 'Search presets' });
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: 'غيرموجود' } });
  expect(screen.getByText('No preset matches “غيرموجود”.')).toBeTruthy();
  fireEvent.change(field, { target: { value: 'النداء' } });
  fireEvent.keyDown(field, { key: 'Enter' });
  expect(useUi.getState()).toMatchObject({ mode: 'normal', picked: [], popover: null });
  const after = currentView();
  expect(after && partsInOrder(after).map((p) => [p.text, p.role])).toEqual([
    ['(أدعو)', 'role/fiil'],
    ['يا', 'role/harf_nida'],
    ['زيد', 'role/munada'],
  ]);
  expect(useDoc.getState().past).toHaveLength(1);
  useDoc.getState().undo();
  expect(useDoc.getState().doc).toEqual(doc);
});

it('keeps the selection when the picked part is gone by the time the preset is applied', () => {
  open(first);
  loadDoc(null, newDoc('زيد'));
  fireEvent.click(screen.getByRole('option', { name: 'التحذير' }));
  expect(useUi.getState().refusal).toBeTruthy();
  expect(useUi.getState()).toMatchObject({ mode: 'visual', picked: first, popover: null });
  expect(useDoc.getState().past).toHaveLength(0);
});

it('needs a surviving first pick and never focuses an exiting menu', () => {
  const { rerender } = render(<PresetPopover view={view} picks={[]} />);
  expect(screen.queryByRole('dialog')).toBeNull();
  rerender(<PresetPopover view={view} picks={['gone']} />);
  expect(screen.queryByRole('dialog')).toBeNull();
  rerender(<PresetPopover view={view} picks={picks} state="exit" />);
  expect(screen.getByRole('dialog').hasAttribute('inert')).toBe(true);
  expect(document.activeElement).toBe(document.body);
});
