import * as core from '@tarkeeb/core';
import { blankEntry, type IsmEntry, type VerbEntry } from '@tarkeeb/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BabPicker, cleanEntry, IsmForm, ParticleForm, VerbForm } from './forms.tsx';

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

function IsmCard() {
  const [entry, setEntry] = useState<IsmEntry>(blankEntry('ism'));
  return (
    <>
      <IsmForm value={entry} onChange={setEntry} />
      <output>{JSON.stringify(cleanEntry(entry))}</output>
    </>
  );
}

describe('Notes cards', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('edits both kinds of plural independently and saves only the remaining words', () => {
    render(<IsmCard />);
    const type = (name: RegExp, value: string) =>
      fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
    const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    type(/^Singular/, 'مدرسة');
    type(/^English/, 'school');
    click('Add sound plural');
    type(/^Sound/, 'مدرسات');
    click('Add broken plural');
    type(/^Broken/, 'draft');
    click('Add another broken plural');
    type(/^Broken/, ' مدارس ');
    click('Remove broken');
    type(/^Note/, 'Both plural forms');
    type(/^Pattern/, 'مَفْعَلَة');
    expect(JSON.parse(screen.getByRole('status').textContent ?? '')).toEqual({
      ...blankEntry('ism', 'مدرسة'),
      english: 'school',
      soundPlurals: ['مدرسات'],
      brokenPlurals: ['مدارس'],
      note: 'Both plural forms',
      facts: { 'attr/wazn': 'مَفْعَلَة' },
    });
  });

  it('keeps only the final typed letter per box and resets an emptied root to three boxes', () => {
    render(<IsmCard />);
    for (const n of ['fourth', 'fifth']) {
      fireEvent.click(screen.getByRole('button', { name: `Add a ${n} root letter` }));
    }
    const last = screen.getByRole('textbox', { name: 'Root letter 5' });
    fireEvent.change(last, { target: { value: 'تب ' } });
    expect(last).toHaveProperty('value', 'ب');
    fireEvent.change(last, { target: { value: '' } });
    expect(screen.getAllByRole('textbox', { name: /Root letter/ })).toHaveLength(3);
    expect(JSON.parse(screen.getByRole('status').textContent ?? '').root).toEqual([]);
  });

  it('shows the particle’s own note and no empty Word facts section', () => {
    const entry = { ...blankEntry('harf', 'في'), note: 'place' };
    const change = vi.fn();
    render(<ParticleForm value={entry} onChange={change} />);
    expect(screen.queryByRole('heading', { name: 'Word facts' })).toBeNull();
    fireEvent.change(screen.getByDisplayValue('place'), { target: { value: 'time or place' } });
    expect(change).toHaveBeenCalledWith({ ...entry, note: 'time or place' });
  });

  it('passes through particle facts if the course offers a lexical group field', () => {
    // The registry permits this fact, but the default course does not ask for it on particles.
    const group = core.entryAttributes('harf').filter((a) => a.id === 'attr/lexgroup');
    vi.spyOn(core, 'wordFactFields').mockReturnValue(group);
    const entry = blankEntry('harf', 'إنّ');
    const change = vi.fn();
    render(<ParticleForm value={entry} onChange={change} />);
    fireEvent.change(screen.getByRole('combobox', { name: /^Lexical group/ }), {
      target: { value: 'lex/inna' },
    });
    expect(change).toHaveBeenCalledWith({ ...entry, facts: { 'attr/lexgroup': 'lex/inna' } });
  });
});

it('cleanEntry trims words and facts without mutating the draft or flattening lists', () => {
  const draft = {
    note: '  ',
    words: [' كتاب ', '', '  ', 3],
    facts: { pattern: ' فعل ', blank: ' ', unset: undefined, letters: ['ك', 'ت', 'ب'] },
  };
  expect(cleanEntry(draft)).toStrictEqual({
    words: ['كتاب', 3],
    facts: { pattern: 'فعل', letters: ['ك', 'ت', 'ب'] },
  });
  expect(draft.note).toBe('  ');
  expect(draft.words[0]).toBe(' كتاب ');
  expect(draft.facts.pattern).toBe(' فعل ');
});
