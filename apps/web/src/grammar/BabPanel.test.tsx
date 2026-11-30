import { babOf } from '@tarkeeb/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BabPanel } from './BabPanel.tsx';
import { actionOf } from './GraphUi.tsx';

// A verb form's principal parts, opened from its node in the Ṣarf view (HANDOFF-sarf §7).
describe('BabPanel', () => {
  it('names the form and lists its model verb’s principal parts from the registry', () => {
    render(<BabPanel id="bab/a_u" state="enter" onClose={() => {}} />);
    const panel = screen.getByRole('complementary', { name: 'نَصَرَ يَنْصُرُ' });
    expect(panel.textContent).toContain('Verb form (ن)');
    const parts = within(panel)
      .getAllByRole('definition')
      .map((d) => d.textContent);
    expect(parts).toEqual(['نَصَرَ', 'يَنْصُرُ', 'نَصْرٌ', '(ن)باب نصر', 'To Help']);
    const names = within(panel)
      .getAllByRole('term')
      .map((d) => d.textContent);
    expect(names[0]).toContain('past tense verb');
    expect(names[1]).toContain('present/future tense verb');
    // Focus moves in, so Esc and the screen reader start there.
    expect(document.activeElement).toBe(panel);
  });

  it('an enhanced form by its numeral; no meaning where the course gives none', () => {
    render(<BabPanel id="bab/form_4" state="enter" onClose={() => {}} />);
    const panel = screen.getByRole('complementary');
    expect(panel.textContent).toContain('Verb form (IV)');
    expect(
      within(panel)
        .getAllByRole('definition')
        .map((d) => d.textContent),
    ).toEqual([
      babOf('bab/form_4')?.past,
      babOf('bab/form_4')?.present,
      babOf('bab/form_4')?.masdar,
      '(IV)باب الإفعال',
    ]);
  });

  it('holds the model verb’s tables where they are passed in, and closes by × or Esc', () => {
    const close = vi.fn();
    render(
      <BabPanel
        id="bab/a_i"
        state="enter"
        onClose={close}
        tables={<section aria-label="Conjugation of (ض)" />}
      />,
    );
    expect(screen.getByRole('region', { name: 'Conjugation of (ض)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(screen.getByRole('complementary'), { key: 'Escape' });
    expect(close).toHaveBeenCalledTimes(2);
  });
});

describe('what a click does in the Ṣarf view', () => {
  const view = { kind: 'sarf' } as const;
  const node = { id: 'x', key: 'x', ar: 'x', colour: 'none', title: '' } as const;
  it('a verb form opens its principal parts; a word class shows its links', () => {
    expect(actionOf({ ...node, kind: 'bab', bab: 'bab/a_u' }, view)).toBe(
      'see its principal parts',
    );
    expect(actionOf({ ...node, kind: 'class', to: { kind: 'focus', id: 'class/ism' } }, view)).toBe(
      'show its links',
    );
    expect(actionOf({ ...node, kind: 'sign' }, view)).toBeUndefined();
  });
});
