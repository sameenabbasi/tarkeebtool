import * as core from '@tarkeeb/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImplicitPopover } from './ImplicitPopover.tsx';
import { currentView, loadDoc, useUi } from './store.ts';

function open(state?: 'enter' | 'exit') {
  const doc = core.newDoc('قام زيد');
  loadDoc(null, doc);
  const view = core.makeView(doc);
  const part = core.partsInOrder(view)[0] as core.Part;
  useUi.getState().openPopover({ kind: 'implicit', id: part.id });
  render(<ImplicitPopover view={view} id={part.id} state={state} />);
  return screen.getByRole('combobox', { name: 'The implied word' });
}

function addedWord() {
  const view = currentView() as core.View;
  const parts = core.partsInOrder(view);
  expect(parts.map((p) => p.node.kind)).toEqual(['leaf', 'implicit', 'leaf']);
  expect(useUi.getState().popover).toBeNull();
  return parts[1]?.node;
}

afterEach(() => {
  useUi.getState().reset();
  vi.restoreAllMocks();
});

describe('ImplicitPopover', () => {
  it('filters pronouns and inserts the vocalised, classified preset after the anchor', () => {
    const input = open();
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: 'هو' } });
    expect(screen.getByRole('option', { name: 'هُوَ' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'هِيَ' })).toBeNull();
    fireEvent.keyDown(input, { key: '1', code: 'Digit1' });
    expect(addedWord()).toMatchObject({
      text: 'هُوَ',
      implicitKind: 'mustatir',
      wordClass: 'class/damir_mustatir',
      anchor: { side: 'after' },
    });
  });

  it('offers only kinds for free text and adds the trimmed word as محذوف on Enter', () => {
    const input = open();
    fireEvent.change(input, { target: { value: '  كائن  ' } });
    expect(screen.queryByRole('group', { name: 'ضمير مستتر' })).toBeNull();
    expect(screen.getByRole('option', { name: '(كائن) محذوف', selected: true })).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(addedWord()).toMatchObject({ implicitKind: 'mahdhuf', text: 'كائن' });
  });

  it('allows an estimated word without supplying its text or class', () => {
    open();
    fireEvent.click(screen.getByRole('option', { name: 'مقدر' }));
    const added = addedWord();
    expect(added).toMatchObject({ implicitKind: 'muqaddar' });
    expect(added).not.toHaveProperty('text');
    expect(added).not.toHaveProperty('wordClass');
  });

  it('retains identifiable choices even if the registry lacks kind labels', () => {
    vi.spyOn(core, 'attributeOf').mockReturnValue(undefined);
    open();
    fireEvent.click(screen.getByRole('option', { name: 'contained' }));
    expect(addedWord()).toMatchObject({ implicitKind: 'contained' });
  });

  it('does not reclaim focus while exiting or offer a menu for a missing part', () => {
    const input = open('exit');
    expect(document.activeElement).not.toBe(input);
    expect(input.closest('[inert]')).not.toBeNull();
    const { container } = render(
      <ImplicitPopover view={core.makeView(core.newDoc('قام'))} id="gone" />,
    );
    expect(container.childElementCount).toBe(0);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});
