import {
  type AnalysisDoc,
  type AttrValue,
  applyOp,
  makeView,
  newDoc,
  partsInOrder,
} from '@tarkeeb/core';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useSettings } from '../app/settings.ts';
import { Inspector } from './Inspector.tsx';
import { loadDoc, useDoc, useView } from './store.ts';

/** A one-word sentence whose word has a class and recorded attributes, loaded in the editor. */
function word(cls: string | undefined, attrs: Record<string, AttrValue> = {}, text = 'كَلِمَةٌ') {
  let doc: AnalysisDoc = newDoc(text);
  const id = partsInOrder(makeView(doc))[0]?.id as string;
  if (cls) doc = applyOp(doc, { op: 'class.set', nodeId: id, wordClass: cls }).doc;
  for (const [attr, value] of Object.entries(attrs))
    doc = applyOp(doc, { op: 'attr.set', target: { node: id }, attr, value }).doc;
  loadDoc(null, doc);
  render(<Harness id={id} />);
  return id;
}

function Harness({ id }: { id: string }) {
  const view = useView();
  return view ? <Inspector view={view} id={id} /> : null;
}

const inspector = () => screen.getByRole('region', { name: /^Inspector for/ });
const section = (name: RegExp) => within(inspector()).queryByRole('region', { name });
const IRAB = /^الإعراب/;
const SARF = /^الصرف/;
const MUJAM = /^المعجم/;
const toggle = (name: RegExp) => within(inspector()).getByRole('button', { name });
/** The comboboxes of a section, by the Arabic their names start with. */
const selects = (s: HTMLElement | null) =>
  s
    ? within(s)
        .queryAllByRole('combobox')
        .map((c) => accessibleText(c))
    : [];
const accessibleText = (el: HTMLElement) =>
  (el.closest('label')?.querySelector('[lang="ar"]')?.textContent ?? '').trim();
const attrs = (id: string) => useDoc.getState().doc?.nodes[id]?.attrs ?? {};
const steps = () => useDoc.getState().past.length;

beforeEach(() => {
  localStorage.clear();
  useSettings.setState({ suggestions: false });
});
afterEach(() => localStorage.clear());

describe('Inspector sections: which fields a part shows', () => {
  it('a noun: its iʿrāb and ṣarf, no ṣīgha grid; the dictionary waits shut', () => {
    word('class/ism');
    expect(section(IRAB)).not.toBeNull();
    expect(selects(section(IRAB))).toEqual(
      expect.arrayContaining(['الحالة الإعرابية الظاهرة أو المقدرة', 'علامة الإعراب']),
    );
    expect(selects(section(SARF))).toEqual(
      expect.arrayContaining(['العدد', 'المنصرف وغير المنصرف', 'نوع الآخر']),
    );
    expect(within(inspector()).queryByRole('grid')).toBeNull();
    // Nothing recorded in it: المعجم is shut until opened.
    expect(section(MUJAM)).toBeNull();
    expect(toggle(MUJAM).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle(MUJAM));
    expect(selects(section(MUJAM))).toEqual(expect.arrayContaining(['الجنس', 'العقل']));
    expect(within(section(MUJAM) as HTMLElement).getAllByRole('textbox').length).toBeGreaterThan(0);
  });

  it('a مضارع: state, sign, ending, the grid in place of person, gender and number', () => {
    word('class/fiil_mudari', {}, 'يَكْتُبُونَ');
    expect(selects(section(IRAB))).toEqual(
      expect.arrayContaining(['الحالة الإعرابية الظاهرة أو المقدرة', 'علامة الإعراب']),
    );
    const sarf = section(SARF) as HTMLElement;
    expect(within(sarf).getByRole('grid', { name: /^الصيغة/ })).toBeTruthy();
    expect(selects(sarf)).toEqual(expect.arrayContaining(['نوع الآخر', 'وزن الفعل']));
    expect(selects(sarf)).not.toContain('العدد');
    expect(selects(sarf)).not.toContain('الشخص');
    fireEvent.click(toggle(MUJAM));
    expect(selects(section(MUJAM))).not.toContain('الجنس');
    expect(selects(section(MUJAM))).toContain('اللزوم والتعدي');
  });

  it('the verb forms come grouped, simple then enhanced, as the course names them', () => {
    word('class/fiil_mudari', {}, 'يَكْتُبُونَ');
    const form = within(section(SARF) as HTMLElement)
      .getAllByRole('combobox')
      .find((c) => accessibleText(c) === 'وزن الفعل') as HTMLSelectElement;
    const groups = [...form.querySelectorAll('optgroup')].map((g) => g.label);
    expect(groups).toEqual(['ثلاثي مجرد · simple verb forms', 'مزيد · enhanced verb forms']);
    expect(form.querySelector('option[value="bab/a_u"]')?.textContent).toBe('نَصَرَ يَنْصُرُ · (ن)');
  });

  it('a ماضي is built: no state or sign', () => {
    word('class/fiil_madi', {}, 'كَتَبَ');
    expect(selects(section(IRAB))).not.toContain('علامة الإعراب');
    expect(selects(section(IRAB))).not.toContain('الحالة الإعرابية الظاهرة أو المقدرة');
    expect(selects(section(IRAB))).toContain('علامة البناء');
    expect(within(section(SARF) as HTMLElement).getByRole('grid')).toBeTruthy();
  });

  it('a حرف: only the bināʾ fields of الإعراب; no grid and no form of its own', () => {
    word('class/harf_jarr', {}, 'مِنْ');
    expect(selects(section(IRAB))).toEqual([
      'الإعراب والبناء',
      'علامة البناء',
      'سبب البناء أو التحريك',
    ]);
    const sarf = section(SARF) as HTMLElement;
    expect(within(sarf).queryByRole('grid')).toBeNull();
    expect(selects(sarf)).not.toContain('المنصرف وغير المنصرف');
    expect(selects(sarf)).not.toContain('نوع الآخر');
  });

  it('a ضمير: the grid, and nothing else of ṣarf', () => {
    word('class/damir_muttasil', {}, 'هُمْ');
    const sarf = section(SARF) as HTMLElement;
    expect(within(sarf).getByRole('grid')).toBeTruthy();
    expect(selects(sarf)).toEqual([]);
    expect(within(sarf).queryAllByRole('textbox')).toEqual([]);
  });

  it('the Class select keeps its two-space indentation', () => {
    word('class/ism');
    const cls = within(inspector()).getByRole('combobox', { name: 'Class' });
    expect([...cls.querySelectorAll('option')].some((o) => o.textContent === '  علم')).toBe(true);
  });

  it('a field offered only while its condition holds (why a diptote) appears with it', () => {
    const id = word('class/alam', {}, 'إِبْرَاهِيمَ');
    expect(selects(section(SARF))).not.toContain('أسباب منع الصرف');
    const sarf = within(section(SARF) as HTMLElement)
      .getAllByRole('combobox')
      .find((c) => accessibleText(c) === 'المنصرف وغير المنصرف') as HTMLSelectElement;
    act(() => {
      fireEvent.change(sarf, { target: { value: 'mamnu' } });
    });
    expect(attrs(id)['attr/sarf']).toBe('mamnu');
    expect(selects(section(SARF))).toContain('أسباب منع الصرف');
    const why = within(section(SARF) as HTMLElement)
      .getAllByRole('combobox')
      .find((c) => accessibleText(c) === 'أسباب منع الصرف') as HTMLSelectElement;
    // The causes come under their headings; a heading is not a choice.
    expect([...why.querySelectorAll('optgroup')].map((g) => g.label)).toHaveLength(3);
    expect(sarf.querySelector('option[value="mamnu"]')?.textContent).toBe('غير منصرف · Diptote');
  });
});

describe('Inspector sections: deprecated and stale facts', () => {
  it('a deprecated field shows only where recorded, says so, and clears', async () => {
    const id = word('class/fiil', { 'attr/tense': 'madi' }, 'كَتَبَ');
    const sarf = section(SARF) as HTMLElement;
    expect(within(sarf).getByText(/^No longer asked/)).toBeTruthy();
    act(() => {
      fireEvent.click(within(sarf).getByRole('button', { name: /^Clear زمن الفعل/ }));
    });
    expect(attrs(id)['attr/tense']).toBeUndefined();
    // It fades out (S9), then goes.
    await waitFor(() =>
      expect(within(section(SARF) as HTMLElement).queryByText(/^No longer asked/)).toBeNull(),
    );
  });

  it('a fact the class does not take is listed under "Not for this class", with Clear', () => {
    const id = word('class/ism', { 'attr/voice': 'majhul' });
    const sarf = section(SARF) as HTMLElement;
    const list = within(sarf).getByRole('list', { name: 'Not for this class' });
    // The book's label (Tasheel al-Nahw p. 116): «مجهول · passive voice».
    expect(within(list).getByText(/^مجهول · passive voice$/)).toBeTruthy();
    act(() => {
      fireEvent.click(within(list).getByRole('button', { name: /^Clear/ }));
    });
    expect(attrs(id)['attr/voice']).toBeUndefined();
    expect(within(section(SARF) as HTMLElement).queryByRole('list')).toBeNull();
  });
});

describe('Inspector sections: the ṣīgha grid', () => {
  it('a cell records person, gender and number as one undo step', () => {
    const id = word('class/fiil_mudari', {}, 'يَكْتُبُونَ');
    const before = steps();
    const grid = within(section(SARF) as HTMLElement).getByRole('grid');
    act(() => {
      fireEvent.click(within(grid).getByRole('gridcell', { name: /^#3,/ }));
    });
    expect(steps()).toBe(before + 1);
    expect(attrs(id)).toMatchObject({
      'attr/person': 'ghaib',
      'attr/gender': 'mudhakkar',
      'attr/number': 'jam',
    });
    expect(within(grid).getByRole('gridcell', { name: /^#3,/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
    act(() => useDoc.getState().undo());
    expect(attrs(id)['attr/person']).toBeUndefined();
  });

  it('a command verb: only the cells of the command table can be chosen', () => {
    word('class/fiil_amr', {}, 'اُكْتُبْ');
    const grid = within(section(SARF) as HTMLElement).getByRole('grid');
    expect(within(grid).getByRole('gridcell', { name: /^#1,/ }).getAttribute('aria-disabled')).toBe(
      'true',
    );
    expect(
      within(grid).getByRole('gridcell', { name: /^#7,/ }).getAttribute('aria-disabled'),
    ).toBeNull();
  });
});

describe('Inspector sections: the expected sign', () => {
  const plural = {
    'attr/number': 'jam_mudhakkar_salim',
    'attr/inflection_state': 'rafa',
  };

  it('suggests nothing with Suggestions off', () => {
    word('class/ism', plural, 'المُسْلِمُونَ');
    expect(within(inspector()).queryByText(/^Suggested:/)).toBeNull();
  });

  it('with Suggestions on: "Suggested: الواو · Use" records it in one step', () => {
    useSettings.setState({ suggestions: true });
    const id = word('class/ism', plural, 'المُسْلِمُونَ');
    const irab = section(IRAB) as HTMLElement;
    expect(within(irab).getByText(/^Suggested:/).textContent).toContain('الواو');
    expect(within(irab).getByText(/^Suggested:/).textContent).toContain('جمع المذكر السالم');
    const before = steps();
    act(() => {
      fireEvent.click(within(irab).getByRole('button', { name: 'Use' }));
    });
    expect(steps()).toBe(before + 1);
    expect(attrs(id)['attr/irab_sign']).toBe('waw');
    // Recorded: nothing left to suggest.
    expect(within(section(IRAB) as HTMLElement).queryByText(/^Suggested:/)).toBeNull();
  });
});

describe('Inspector sections: motion', () => {
  it('a field the class brings rises in (S9); reopening a section replays nothing', async () => {
    word('class/alam', {}, 'إِبْرَاهِيمَ');
    const sarfSelect = () =>
      within(section(SARF) as HTMLElement)
        .getAllByRole('combobox')
        .find((c) => accessibleText(c) === 'المنصرف وغير المنصرف') as HTMLSelectElement;
    // Shown with the word: nothing rises.
    expect((section(SARF) as HTMLElement).querySelector('.m-rise')).toBeNull();
    act(() => {
      fireEvent.change(sarfSelect(), { target: { value: 'mamnu' } });
    });
    const why = within(section(SARF) as HTMLElement)
      .getAllByRole('combobox')
      .find((c) => accessibleText(c) === 'أسباب منع الصرف') as HTMLElement;
    expect(why.closest('.m-rise')).not.toBeNull();
    // Shut, then open again: its fields are just there.
    fireEvent.click(toggle(SARF));
    await waitFor(() => expect(section(SARF)).toBeNull());
    fireEvent.click(toggle(SARF));
    expect((section(SARF) as HTMLElement).querySelector('.m-rise')).toBeNull();
  });
});

describe('Inspector sections: open and shut', () => {
  it('is remembered per section; المعجم opens by itself once something in it is recorded', () => {
    word('class/ism', { 'attr/lemma': 'كلمة' });
    expect(section(MUJAM)).not.toBeNull();
    fireEvent.click(toggle(IRAB));
    expect(toggle(IRAB).getAttribute('aria-expanded')).toBe('false');
    expect(localStorage.getItem('tarkeeb.inspector.irab')).toBe('shut');
  });

  it('a shut section stays shut for the next word', () => {
    localStorage.setItem('tarkeeb.inspector.sarf', 'shut');
    word('class/ism');
    expect(section(SARF)).toBeNull();
    expect(section(IRAB)).not.toBeNull();
  });
});
