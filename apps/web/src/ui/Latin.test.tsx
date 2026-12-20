import { render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useSettings } from '../app/settings.ts';
import { Latin } from './Latin.tsx';

describe('Latin', () => {
  afterEach(() => useSettings.setState({ transliteration: false }));

  it('shows nothing while Transliteration is off (the default)', () => {
    const { container } = render(<Latin text="مبتدأ" />);
    expect(container.textContent).toBe('');
  });

  it('shows the reading, hidden from screen readers, once it is on', () => {
    useSettings.setState({ transliteration: true });
    const { container } = render(<Latin text="مفعول به" />);
    const el = container.querySelector('[data-latin]');
    expect(el?.textContent).toBe('mafʿūl bih');
    expect(el?.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows nothing for a label it cannot read', () => {
    useSettings.setState({ transliteration: true });
    const { container } = render(<Latin text="مصطلحي الخاص" />);
    expect(container.textContent).toBe('');
  });
});
