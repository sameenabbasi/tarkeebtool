import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Appear, AppearProvider } from './appear.tsx';

it('skips the first paint and keeps the entrance decision across updates', () => {
  const list = (items: string[]) => (
    <AppearProvider>
      <ul>
        {items.map((item) => (
          <Appear as="li" key={item} cls="m-rise" className="entry">
            {item}
          </Appear>
        ))}
      </ul>
    </AppearProvider>
  );
  const { rerender } = render(list(['first']));
  const first = screen.getByText('first');
  expect(first.className).toBe('entry');
  rerender(list(['first', 'second']));
  const second = screen.getByText('second');
  expect(second.className).toBe('entry m-rise');
  rerender(list(['second', 'first']));
  expect(screen.getByText('first')).toBe(first);
  expect(first.className).toBe('entry');
  expect(screen.getByText('second')).toBe(second);
  expect(second.className).toBe('entry m-rise');
});

it('waits for the first ready paint and stays armed even if readiness lapses', () => {
  const layer = (name: string, ready: boolean) => (
    <AppearProvider ready={ready}>
      <Appear as="section" key={name} cls="m-fade">
        {name}
      </Appear>
    </AppearProvider>
  );
  const { rerender } = render(layer('loading', false));
  expect(screen.getByText('loading').hasAttribute('class')).toBe(false);
  rerender(layer('diagram', true));
  expect(screen.getByText('diagram').hasAttribute('class')).toBe(false);
  rerender(layer('replacement', false));
  expect(screen.getByText('replacement').className).toBe('m-fade');
});
