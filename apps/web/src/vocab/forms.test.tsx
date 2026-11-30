import { blankEntry, type VerbEntry } from '@tarkeeb/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { BabPicker, cleanEntry, VerbForm } from './forms.tsx';

function Picker({ start }: { start?: string }) {
  const [bab, setBab] = useState(start);
  return (
    <>
      <BabPicker value={bab} onChange={setBab} />
      <output>{bab ?? 'none'}</output>
    </>
  );
}

describe('the verb form picker', () => {
  it('is one radio group: Not set, the six simple forms in the course’s order, then II–X', () => {
    render(<Picker />);
    const group = screen.getByRole('radiogroup', { name: /^Verb form/ });
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(16);
    const names = radios.map((r) => r.closest('label')?.textContent);
    expect(names.slice(0, 7)).toEqual([
      'Not set',
      '(ن)نَصَرَ يَنْصُرُ',
      '(ض)ضَرَبَ يَضْرِبُ',
      '(س)سَمِعَ يَسْمَعُ',
      '(ف)فَتَحَ يَفْتَحُ',
      '(ك)كَرُمَ يَكْرُمُ',
      '(ح)حَسِبَ يَحْسِبُ',
    ]);
    expect(names.at(-1)).toBe('(X)اِسْتَفْعَلَ يَسْتَفْعِلُ');
    // Nothing is chosen for the learner: Not set is the default.
    expect(within(group).getByRole('radio', { name: 'Not set' })).toHaveProperty('checked', true);
  });

  it('records the chosen form, and Not set clears it', () => {
    render(<Picker />);
    fireEvent.click(screen.getByRole('radio', { name: /^\(ض\)/ }));
    expect(screen.getByRole('status').textContent).toBe('bab/a_i');
    expect(screen.getByRole('radio', { name: /^\(ض\)/ })).toHaveProperty('checked', true);
    fireEvent.click(screen.getByRole('radio', { name: /^\(VIII\)/ }));
    expect(screen.getByRole('status').textContent).toBe('bab/form_8');
    fireEvent.click(screen.getByRole('radio', { name: 'Not set' }));
    expect(screen.getByRole('status').textContent).toBe('none');
  });

  it('shows a recorded form as chosen', () => {
    render(<Picker start="bab/i_a" />);
    expect(screen.getByRole('radio', { name: /^\(س\)/ })).toHaveProperty('checked', true);
  });
});

function Form() {
  const [v, setV] = useState<VerbEntry>(blankEntry('fil', 'ذَهَبَ'));
  return (
    <>
      <VerbForm value={v} onChange={setV} />
      <output>{JSON.stringify(cleanEntry(v).facts)}</output>
    </>
  );
}

describe('the verb form', () => {
  it('keeps the form and the Word facts in the facts map, and drops what is left unset', () => {
    render(<Form />);
    fireEvent.click(screen.getByRole('radio', { name: /^\(ف\)/ }));
    fireEvent.change(screen.getByRole('combobox', { name: /^Transitivity/ }), {
      target: { value: 'lazim' },
    });
    expect(JSON.parse(screen.getByRole('status').textContent ?? '')).toEqual({
      'attr/verb_form': 'bab/a_a',
      'attr/transitivity': 'lazim',
    });
    fireEvent.change(screen.getByRole('combobox', { name: /^Transitivity/ }), {
      target: { value: '' },
    });
    expect(JSON.parse(screen.getByRole('status').textContent ?? '')).toEqual({
      'attr/verb_form': 'bab/a_a',
    });
    // A verb's root has three or four letters: one box can be added, not two.
    fireEvent.click(screen.getByRole('button', { name: 'Add a fourth root letter' }));
    expect(screen.queryByRole('button', { name: /Add a fifth root letter/ })).toBeNull();
  });

  it('offers the course pairs, Not set first', () => {
    render(<Form />);
    const options = within(screen.getByRole('combobox', { name: /^Transitivity/ }))
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(options.slice(0, 3)).toEqual([
      'Not set',
      'لازم · Intransitive',
      'متعد لمفعول · Transitive',
    ]);
  });
});
