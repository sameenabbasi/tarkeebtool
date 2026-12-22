import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Latin } from './Latin.tsx';

describe('Latin', () => {
  it('shows nothing while Transliteration is off (the default)', () => {
    const { container } = render(<Latin text="مبتدأ" on={false} />);
    expect(container.textContent).toBe('');
  });

  it('shows the reading, hidden from screen readers, once it is on', () => {
    const { container } = render(<Latin text="مفعول به" on />);
    const el = container.querySelector('[data-latin]');
    expect(el?.textContent).toBe('mafʿūl bih');
    expect(el?.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows nothing without a label', () => {
    const { container } = render(<Latin text={undefined} on />);
    expect(container.textContent).toBe('');
  });

  it('shows nothing for a label it cannot read', () => {
    const { container } = render(<Latin text="مصطلحي الخاص" on />);
    expect(container.textContent).toBe('');
  });
});
