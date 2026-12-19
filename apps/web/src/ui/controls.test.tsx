import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Button } from './Button.tsx';
import { Chip } from './Chip.tsx';
import { Field } from './Field.tsx';
import { Icon } from './Icon.tsx';
import { Kbd } from './Kbd.tsx';
import { Tile } from './Tile.tsx';
import { Toast } from './Toast.tsx';

it('Button defaults to a non-submit control and keeps an icon-only control named', () => {
  const close = vi.fn();
  render(
    <>
      <Button>Cancel</Button>
      <Button
        variant="ghost"
        iconOnly
        icon={<Icon name="close" />}
        aria-label="Close"
        onClick={close}
      />
      <Button type="submit" variant="primary">
        Save{' '}
        <Kbd keep onInk>
          Enter
        </Kbd>
      </Button>
    </>,
  );
  expect(screen.getByRole('button', { name: 'Cancel' }).getAttribute('type')).toBe('button');
  const button = screen.getByRole('button', { name: 'Close' });
  expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  fireEvent.click(button);
  expect(close).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'Save Enter' }).getAttribute('type')).toBe('submit');
  expect(screen.getByText('Enter').className).toMatch(/onInk/);
  expect(screen.getByText('Enter').className).toMatch(/keep/);
});

it('Field associates each label and optional hint with its own input, RTL only for Arabic', () => {
  render(
    <>
      <Field label="Word" arabic hint="Include vowels" />
      <Field label="Meaning" />
    </>,
  );
  const word = screen.getByRole('textbox', { name: 'Word', description: 'Include vowels' });
  expect(word.lang).toBe('ar');
  expect(word.dir).toBe('rtl');
  const meaning = screen.getByRole('textbox', { name: 'Meaning' });
  expect(meaning.dir).toBe('');
  expect(meaning.hasAttribute('aria-describedby')).toBe(false);
});

it('Chip uses case colours for Arabic roles, not for status messages', () => {
  render(
    <>
      <Chip kind="role" case="raf">
        فاعل
      </Chip>
      <Chip kind="status">Complete</Chip>
    </>,
  );
  const role = screen.getByText('فاعل');
  expect(role.lang).toBe('ar');
  expect(role.dir).toBe('rtl');
  for (const token of ['edge', 'fill', 'text']) {
    expect(role.style.getPropertyValue(`--chip-${token}`)).toBe(`var(--case-raf-${token})`);
  }
  const status = screen.getByText('Complete');
  expect(status.lang).toBe('');
  expect(status.dir).toBe('');
  expect(status.style.getPropertyValue('--chip-edge')).toBe('');
});

it('Tile distinguishes unanalysed and typed words and keeps source, pick and cursor marks distinct', () => {
  const { rerender } = render(<Tile labelled={false}>زيد</Tile>);
  const tile = screen.getByRole('button', { name: 'زيد', pressed: false });
  expect(tile.lang).toBe('ar');
  expect(tile.dir).toBe('rtl');
  expect(tile.className).toMatch(/unlabelled/);
  rerender(
    <Tile labelled={false} typed pending>
      زيد
    </Tile>,
  );
  expect(tile.className).not.toMatch(/unlabelled/);
  expect(tile.hasAttribute('data-pending')).toBe(true);
  expect(tile.hasAttribute('data-cursor')).toBe(false);
  expect(tile.querySelector('[data-source-mark]')).toBeTruthy();
  rerender(<Tile picked>زيد</Tile>);
  expect(screen.getByRole('button', { name: 'زيد', pressed: true })).toBe(tile);
  expect(tile.hasAttribute('data-pending')).toBe(false);
  expect(tile.hasAttribute('data-cursor')).toBe(false);
  expect(tile.querySelector('[data-pick-mark]')).toBeTruthy();
  rerender(
    <Tile selected pending inBank noted highlight edge="var(--case-raf-edge)">
      زيد
    </Tile>,
  );
  expect(screen.getByRole('button', { name: /in vocab bank/, pressed: true })).toBe(tile);
  expect(tile.hasAttribute('data-cursor')).toBe(true);
  expect(tile.querySelector('[data-source-mark]')).toBeTruthy();
  expect(tile.querySelector('[data-pick-mark]')).toBeNull();
  expect(tile.className).toMatch(/highlight/);
  expect(tile.style.getPropertyValue('--tile-edge')).toBe('var(--case-raf-edge)');
  expect(tile.querySelectorAll('[aria-hidden="true"]')).toHaveLength(3);
});

it('Tile marks implicit words as ghosts without hiding their name', () => {
  render(<Tile hiddenWord>(هو)</Tile>);
  expect(screen.getByRole('button', { name: '(هو)' }).className).toMatch(/hidden/);
});

it('Toast stays outside the app, pauses for pointer and keyboard users, and offers Undo', () => {
  const undo = vi.fn();
  const hold = vi.fn();
  const { container, rerender } = render(
    <Toast place="chip" onHold={hold} action={{ label: 'Undo', onClick: undo }}>
      Removed
    </Toast>,
  );
  const status = screen.getByRole('status');
  expect(container.contains(status)).toBe(false);
  expect(status.dataset.place).toBe('chip');
  expect(status.dataset.state).toBe('enter');
  fireEvent.pointerOver(status);
  fireEvent.pointerOut(status);
  const action = screen.getByRole('button', { name: 'Undo' });
  action.focus();
  fireEvent.click(action);
  action.blur();
  expect(hold.mock.calls).toEqual([[true], [false], [true], [false]]);
  expect(undo).toHaveBeenCalledOnce();
  rerender(<Toast state="exit">Restored</Toast>);
  expect(status.dataset.state).toBe('exit');
  expect(status.textContent).toBe('Restored');
  expect(screen.queryByRole('button')).toBeNull();
});
