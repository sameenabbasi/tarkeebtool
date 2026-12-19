import {
  groupOp,
  makeView,
  newDoc,
  newId,
  partsInOrder,
  setRoleOp,
  type View,
} from '@tarkeeb/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { currentView, loadDoc, useDoc, useUi } from '../store.ts';
import { anchorOf, RelationPopover } from './RelationPopover.tsx';

const doc = newDoc('ذهب إلى البيت');
const [verb, preposition, noun] = partsInOrder(makeView(doc)).map((p) => p.id) as [
  string,
  string,
  string,
];

beforeEach(() => loadDoc(null, doc));
afterEach(() => {
  useUi.setState(useUi.getInitialState());
  useDoc.setState(useDoc.getInitialState());
});

function Menu({ view }: { view: View }) {
  const menu = useUi((s) => s.popover);
  return menu?.kind === 'relation' ? <RelationPopover view={view} {...menu} /> : null;
}

function open(view: View, from: string, to: string) {
  useUi.setState({
    tool: 'relate',
    pending: from,
    popover: { kind: 'relation', from, to, query: '' },
  });
  render(<Menu view={view} />);
}

it('offers the expected attachment first, links the group to the verb and shows the arc without reparenting', () => {
  const group = groupOp(makeView(doc), [preposition, noun], 'cx/jar_majrur', newId);
  if (group?.op !== 'group') throw new Error('Expected a prepositional phrase');
  const phrase = group.nodeId;
  const apply = useDoc.getState().apply;
  expect(apply(group)).toBe(true);
  expect(apply(setRoleOp(currentView() as View, phrase, 'role/mutaalliq'))).toBe(true);
  const before = currentView() as View;
  open(before, phrase, verb);
  expect(screen.getByRole('dialog', { name: 'Relation from إلى البيت to ذهب' })).toBeTruthy();
  expect(screen.getByRole('option', { selected: true }).getAttribute('aria-label')).toBe('التعلق');
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
  const after = currentView() as View;
  expect(after.doc.nodes).toEqual(before.doc.nodes);
  expect(Object.values(after.doc.relations)).toMatchObject([
    { from: { node: phrase }, to: { node: verb }, type: 'rel/taalluq' },
  ]);
  expect(useUi.getState()).toMatchObject({
    popover: null,
    pending: null,
    tool: 'select',
    relations: new Set(['rel/taalluq']),
  });
});

it('searches for a relation to a group and cancels the one-shot tool with Escape', () => {
  const view = makeView(doc);
  const sentence = view.parentOf.get(verb)?.parent.id as string;
  const column = document.createElement('div');
  column.dataset.partColumn = verb;
  const label = document.createElement('div');
  label.dataset.groupLabel = sentence;
  expect(label.matches(anchorOf(view, sentence))).toBe(true);
  expect(column.matches(anchorOf(view, verb))).toBe(true);
  open(view, verb, sentence);
  const field = screen.getByRole('combobox', { name: 'Search relations' });
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: 'غيرموجود' } });
  expect(screen.getByText('No relation matches “غيرموجود”.')).toBeTruthy();
  fireEvent.change(field, { target: { value: 'الرابط' } });
  expect(screen.getByRole('option', { name: 'الرابط', selected: true })).toBeTruthy();
  fireEvent.keyDown(field, { key: 'Escape' });
  expect(useUi.getState()).toMatchObject({
    popover: null,
    pending: null,
    tool: 'select',
    relations: new Set(),
  });
  expect(useDoc.getState().past).toHaveLength(0);
});

it('does not reveal an arc when a stale endpoint makes the link invalid', () => {
  open(makeView(doc), preposition, noun);
  loadDoc(null, newDoc('ذهب'));
  fireEvent.click(screen.getByRole('option', { name: 'العامل والمعمول' }));
  expect(useUi.getState().refusal).toBeTruthy();
  expect(useUi.getState()).toMatchObject({
    popover: null,
    pending: null,
    tool: 'select',
    relations: new Set(),
  });
  expect(useDoc.getState().doc?.relations).toEqual({});
});

it('requires both endpoints and leaves focus alone during exit', () => {
  const view = makeView(doc);
  const { rerender } = render(<RelationPopover view={view} query="" from="gone" to={noun} />);
  expect(screen.queryByRole('dialog')).toBeNull();
  rerender(<RelationPopover view={view} query="" from={verb} to="gone" />);
  expect(screen.queryByRole('dialog')).toBeNull();
  rerender(<RelationPopover view={view} query="" from={verb} to={noun} state="exit" />);
  expect(screen.getByRole('dialog').hasAttribute('inert')).toBe(true);
  expect(document.activeElement).toBe(document.body);
});
