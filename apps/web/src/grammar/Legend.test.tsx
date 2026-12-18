import * as core from '@tarkeeb/core';
import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Legend } from './Legend.tsx';

afterEach(() => vi.restoreAllMocks());

it('adds folded examples to the map only, with right-to-left Arabic and a subclass count', () => {
  const { rerender } = render(<Legend variant="grammar" />);
  expect(screen.getByText('العمد').dir).toBe('rtl');
  expect(screen.getByText('+12 subclasses').closest('dd')?.textContent).toContain(
    'a word class with its subclasses folded',
  );
  expect(
    screen
      .getByText('construction accepted by a role (links to it)')
      .querySelector('[data-dashed=true]'),
  ).toBeTruthy();
  rerender(<Legend variant="sarf" />);
  expect(screen.queryByText('On this page')).toBeNull();
  expect(screen.getByText('Signs by state')).toBeTruthy();
  expect(screen.getByText('جزم').closest('dd')?.textContent).toContain('jazm');
});

it('distinguishes solid, conditional and category links, defaulting an unspecified line to solid', () => {
  const line = (label: string) =>
    screen.getByText(label).querySelector('path')?.getAttribute('stroke-dasharray');
  const { rerender } = render(<Legend variant="grammar" />);
  expect(line('has slot / accepts / subclass')).toBeNull();
  expect(line('only under a condition or in one school')).toBe(core.GRAPH_DASH.dashed);
  expect(line('category is filled by word class')).toBe(core.GRAPH_DASH.dotted);
  vi.spyOn(core, 'graphLegend').mockReturnValue([['Edges', [{ label: 'Default link' }]]]);
  rerender(<Legend variant="overview" />);
  expect(line('Default link')).toBeNull();
});
