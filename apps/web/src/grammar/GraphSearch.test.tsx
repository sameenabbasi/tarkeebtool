import { fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { GraphSearch } from './GraphSearch.tsx';

// The Grammar map's search field with a Latin keyboard (docs/latin-search.md): it finds Arabic from
// Latin letters, digits pick results except 3 and 7 once a query has begun (they are ع and ح), and a
// miss says how the query was read.

function setup() {
  const onPick = vi.fn();
  render(
    <GraphSearch
      centre={null}
      asked={null}
      answer={null}
      inputRef={createRef<HTMLInputElement>()}
      askRef={createRef<HTMLInputElement>()}
      onPick={onPick}
      onDrop={() => {}}
      onAsk={() => {}}
      onAhead={() => {}}
      onLeave={() => {}}
      announce={() => {}}
    />,
  );
  const field = screen.getByRole('combobox', { name: 'Search the grammar' });
  const type = (value: string) => fireEvent.change(field, { target: { value } });
  const key = (k: string, code: string, mods: object = {}) =>
    fireEvent.keyDown(field, { key: k, code, ...mods });
  const options = () => screen.queryAllByRole('option');
  return { field, onPick, type, key, options };
}

describe('Grammar map search, from a Latin keyboard', () => {
  it('finds Arabic from Latin letters: fa3l is فاعل, mbtda is مبتدأ', () => {
    const { type, options } = setup();
    type('fa3l');
    expect(options()[0]?.getAttribute('data-term')).toBe('role/fail');
    type('mbtda');
    expect(options()[0]?.getAttribute('data-term')).toBe('role/mubtada');
    type('Dmyr mtSl');
    expect(options()[0]?.getAttribute('data-term')).toBe('class/damir_muttasil');
  });

  it('still finds by English and by transliteration', () => {
    const { type, options } = setup();
    type('direct object');
    expect(options()[0]?.getAttribute('data-term')).toBe('role/maful_bih');
    type('majrur');
    expect(options()[0]?.getAttribute('data-term')).toBe('role/majrur');
  });

  it('in an empty field every digit picks a suggestion, 3 too', () => {
    const { field, onPick, key } = setup();
    fireEvent.focus(field);
    expect(key('3', 'Digit3')).toBe(false); // default prevented: picked, not typed
    expect(onPick).toHaveBeenLastCalledWith('cat/jumla'); // the third suggestion
  });

  it('once a query has begun, 3 and 7 are typed (fa3l, 7rf), the other digits still pick', () => {
    const { onPick, type, key } = setup();
    type('jmlh'); // 26 results
    expect(key('3', 'Digit3')).toBe(true); // not prevented: the browser types the 3
    expect(key('7', 'Digit7')).toBe(true);
    expect(key('3', 'Numpad3')).toBe(true);
    expect(onPick).not.toHaveBeenCalled();
    expect(key('1', 'Digit1')).toBe(false);
    expect(onPick).toHaveBeenCalledTimes(1);
    type('jmlh'); // a pick clears the field and closes the list
    expect(key('4', 'Digit4')).toBe(false);
    expect(onPick).toHaveBeenCalledTimes(2);
  });

  it('on an Arabic layout the 3 key (٣) keeps picking', () => {
    const { onPick, type, key } = setup();
    type('jmlh');
    expect(key('٣', 'Digit3')).toBe(false);
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('the hints for 3 and 7 give way to an empty gap while a query is typed', () => {
    const { type, options } = setup();
    type('jmlh');
    const has = options()
      .slice(0, 9)
      .map((o) => o.querySelector('kbd')?.textContent ?? null);
    expect(has).toEqual(['1', '2', null, '4', '5', '6', null, '8', '9']);
  });

  it('says how a query was read when nothing matches', () => {
    const { type } = setup();
    type('zzqx');
    expect(screen.getByRole('status').textContent).toContain('Nothing called “zzqx”. Read as زقخ.');
    type('subject-less');
    expect(screen.getByRole('status').textContent).not.toContain('Read as');
  });

  it('leaves case and spelling alone: the scheme tells d from D', () => {
    const { field } = setup();
    expect(field.getAttribute('autocapitalize')).toBe('none');
    expect(field.getAttribute('autocorrect')).toBe('off');
  });
});
