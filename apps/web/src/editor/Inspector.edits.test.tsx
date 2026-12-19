import * as core from '@tarkeeb/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../app/api.ts';
import { examples } from '../app/examples.ts';
import { useSettings } from '../app/settings.ts';
import { Collapse } from '../ui/Collapse.tsx';
import { canInspect, Inspector } from './Inspector.tsx';
import { resetFlow, useFlow } from './label/runtime.ts';
import { currentView, loadDoc, useDoc, useUi, useView } from './store.ts';

const ex01 = examples.ex01 as core.AnalysisDoc;
const ex02 = examples.ex02 as core.AnalysisDoc;
const live = () => currentView() as core.View;
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const change = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } });
const select = (name: string | RegExp) => screen.getByRole<HTMLSelectElement>('combobox', { name });

function Card({ id }: { id: string }) {
  const view = useView();
  return view && <Inspector view={view} id={id} />;
}

function inspect(doc: core.AnalysisDoc, id: string, sentenceId: string | null = null) {
  loadDoc(sentenceId, doc);
  useUi.getState().toggleInspector(true);
  return render(<Card id={id} />);
}

function blank(text = 'زيد') {
  const doc = core.newDoc(text);
  const first = core.partsInOrder(core.makeView(doc))[0] as core.Part;
  return { doc, id: first.id, group: first.parentId as string };
}

afterEach(() => {
  vi.restoreAllMocks();
  useUi.getState().reset();
  resetFlow();
  useSettings.setState({ suggestions: false });
  localStorage.clear();
});

describe('Inspector selection and fields', () => {
  it('inspects parts and groups, not unresolved choices, holes or missing selections', () => {
    const view = core.makeView(ex02);
    expect(canInspect(null, 'ex02:n1')).toBe(false);
    expect(canInspect(view, null)).toBe(false);
    expect(canInspect(view, 'ex02:n1')).toBe(true);
    expect(canInspect(view, 'ex02:n3')).toBe(true);
    expect(canInspect(view, 'ex02:n4')).toBe(true);
    for (const id of ['ex02:c13', 'hole:missing']) {
      expect(canInspect(view, id)).toBe(false);
      expect(render(<Inspector view={view} id={id} />).container.childElementCount).toBe(0);
    }
  });

  it('shows the kind and supplied text of a hidden pronoun instead of a restored form', () => {
    inspect(ex02, 'ex02:n3');
    expect(screen.getByText('Implicit word')).toBeTruthy();
    expect(screen.getByText('ضمير مستتر · هو')).toBeTruthy();
    expect(screen.queryByLabelText('Restored form')).toBeNull();
  });

  it('changes and clears the class and opens the role step for an unlabelled part', () => {
    const { doc, id } = blank();
    inspect(doc, id);
    change(select('Class'), 'class/alam');
    expect(live().doc.nodes[id]).toMatchObject({ wordClass: 'class/alam' });
    change(select('Class'), '');
    expect(live().doc.nodes[id]).not.toHaveProperty('wordClass');
    fireEvent.click(button('Not set'));
    expect(useFlow.getState().popover).toMatchObject({ partId: id, step: 'role' });
  });

  it('trims the restored word on Enter, skips unchanged blur and clears it on leaving the field', () => {
    const { doc, id } = blank('عَ');
    inspect(doc, id);
    const field = screen.getByLabelText('Restored form');
    const segment = () => Object.values(live().doc.segments)[0];
    change(field, ' عن ');
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(segment()?.restored).toBe('عن');
    fireEvent.blur(field);
    expect(useDoc.getState().past).toHaveLength(1);
    field.focus();
    change(field, ' ');
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(segment()).not.toHaveProperty('restored');
    const panel = screen.getByRole('region', { name: 'Inspector for عَ' });
    expect(document.activeElement).toBe(panel);
    expect(useUi.getState().inspectorOpen).toBe(true);
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(useUi.getState().inspectorOpen).toBe(false);
  });

  it('leaves the field before dismissing the modal phone sheet and returns focus to the opener', () => {
    const { doc, id } = blank();
    loadDoc(null, doc);
    useUi.getState().toggleInspector(true);
    render(<button type="button">Inspect</button>);
    const opener = button('Inspect');
    opener.focus();
    render(<Inspector view={live()} id={id} sheet={{ state: 'enter', side: true }} />);
    const dialog = screen.getByRole('dialog', { name: 'Inspector for زيد' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const field = within(dialog).getByLabelText('Note');
    field.focus();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(useUi.getState().inspectorOpen).toBe(true);
    expect(document.activeElement).not.toBe(field);
    fireEvent.click(button('Close the inspector'));
    expect(useUi.getState().inspectorOpen).toBe(false);
    expect(document.activeElement).toBe(opener);
  });
});

describe('Inspector groups and their edges', () => {
  it('distinguishes editable clause facts from derived ones and opens the two group menus', () => {
    const id = 'ex02:n4';
    inspect(ex02, id);
    expect(screen.getAllByTitle('Derived from the graph').map((x) => x.textContent)).toEqual([
      'صغرى',
      'في محل رفع',
      'الواقعة خبرا',
    ]);
    const polarity = select('الإثبات والنفي');
    const definiteness = select('التعريف والتنكير');
    change(polarity, 'manfiyya');
    change(definiteness, 'marifa');
    expect(live().doc.nodes[id]).toMatchObject({
      facets: { 'facet/polarity': 'manfiyya' },
      attrs: { 'attr/definiteness': 'marifa' },
    });
    change(polarity, '');
    change(definiteness, '');
    expect(live().doc.nodes[id]).not.toHaveProperty(['facets', 'facet/polarity']);
    expect(live().doc.nodes[id]?.attrs).toBeUndefined();
    fireEvent.click(button(/^جملة فعلية/));
    expect(useUi.getState().popover).toMatchObject({
      kind: 'groupLabel',
      id,
      step: 'construction',
    });
    fireEvent.click(button('خبر'));
    expect(useUi.getState().popover).toMatchObject({ kind: 'groupLabel', id, step: 'role' });
  });

  it('omits missing registry fields and falls back to raw values for derived labels', () => {
    const { facetOf, attributeOf } = core;
    vi.spyOn(core, 'facetOf').mockImplementation((id) =>
      ['facet/complexity', 'facet/polarity'].includes(id) ? undefined : facetOf(id),
    );
    vi.spyOn(core, 'attributeOf').mockImplementation((id) =>
      ['attr/position', 'attr/definiteness'].includes(id) ? undefined : attributeOf(id),
    );
    inspect(ex02, 'ex02:n4');
    expect(screen.queryByLabelText('الإثبات والنفي')).toBeNull();
    expect(screen.queryByLabelText('التعريف والتنكير')).toBeNull();
    expect(screen.getByText('sughra').title).toBe('Derived from the graph');
    const position = select(/derived: rafa/);
    expect(within(position).getByRole('option', { name: 'nasb' })).toBeTruthy();
  });

  it('adds one hole or all remaining required holes without asking twice', () => {
    const { doc, group } = blank();
    const typed = core.applyOp(doc, {
      op: 'construction.set',
      nodeId: group,
      construction: 'cx/murakkab_idafi',
    }).doc;
    inspect(typed, group);
    expect(screen.queryByLabelText('الإثبات والنفي')).toBeNull();
    expect(button('Add the missing required slots (2)')).toBeTruthy();
    const slot = button('Add a slot: مضاف');
    fireEvent.click(slot);
    expect(slot.title).toContain('Required. 0 filled, 1 empty');
    fireEvent.click(button('Add the missing required slots (1)'));
    expect(core.slotsOf(live(), group).map((s) => [s.role, s.holes.length])).toEqual([
      ['role/mudaf', 1],
      ['role/mudaf_ilayh', 1],
    ]);
    expect(screen.queryByRole('button', { name: /^Add the missing/ })).toBeNull();
  });

  it('does not invent slots or a parent for a custom root without a content model', () => {
    const { doc } = blank();
    const root = doc.roots[0] as string;
    const custom = core.applyOp(doc, {
      op: 'construction.set',
      nodeId: root,
      construction: 'user/custom_group',
    }).doc;
    inspect(custom, root);
    expect(button('custom group')).toBeTruthy();
    expect(screen.queryByText('Slots')).toBeNull();
    expect(screen.queryByText('In its parent')).toBeNull();
    expect(screen.queryByLabelText('Move to group')).toBeNull();
  });

  it('moves a part to the sentence and back into an untyped group', () => {
    const { doc, id, group } = blank('زيد قام');
    inspect(doc, id);
    const move = select('Move to group');
    change(move, '');
    expect(useDoc.getState().past).toHaveLength(0);
    change(move, doc.roots[0] as string);
    expect(live().parentOf.get(id)?.parent.id).toBe(doc.roots[0]);
    expect(within(move).getByRole('option', { name: 'التركيب؟ · قام' })).toBeTruthy();
    change(move, group);
    expect(live().parentOf.get(id)?.parent.id).toBe(group);
  });

  it('accepts the suggested order and toggles other qualifiers independently', () => {
    useSettings.setState({ suggestions: true });
    // In the Kufan reading the subject precedes the verb. Let the learner supply مقدم.
    const doc = core.applyOp(ex02, {
      op: 'qualifiers.set',
      edgeId: 'ex02:e11',
      qualifiers: [],
    }).doc;
    const id = 'ex02:n1';
    inspect(doc, id);
    act(() => useDoc.getState().setReading('ex02:rd19'));
    fireEvent.click(button('Accept'));
    expect(button('مقدم').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
    fireEvent.click(button('وجوبا'));
    fireEvent.click(button('مقدم'));
    expect(live().parentOf.get(id)?.child.qualifiers).toEqual(['qual/wujuban']);
    expect(button('مقدم').getAttribute('aria-pressed')).toBe('false');
  });

  it('overrides and restores the position without losing the role-derived label', () => {
    inspect(ex01, 'ex01:n2');
    const position = select(/derived: رفع/);
    change(position, 'nasb');
    expect(core.positionOf(live(), 'ex01:n2')).toBe('nasb');
    expect(within(position).getByRole('option', { name: 'Use the derived position' })).toBeTruthy();
    change(position, '');
    expect(core.positionOf(live(), 'ex01:n2')).toBe('rafa');
    expect(position.value).toBe('');
  });
});

describe('Inspector notes', () => {
  it('keeps preview edits local, including a highlight on its own, and drops an empty note', () => {
    const save = vi.spyOn(api, 'saveNote').mockResolvedValue({});
    const { doc, id } = blank();
    inspect(doc, id);
    const note = screen.getByLabelText('Note');
    const highlight = screen.getByRole('switch', { name: 'Highlight on the diagram' });
    change(note, '  subject  ');
    fireEvent.blur(note);
    expect(useDoc.getState().notes[id]).toEqual({ text: 'subject', highlight: false });
    fireEvent.click(highlight);
    change(note, '');
    fireEvent.blur(note);
    expect(useDoc.getState().notes[id]).toEqual({ text: '', highlight: true });
    fireEvent.click(highlight);
    expect(useDoc.getState().notes).toEqual({});
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps the edit after a failed save, then reconciles the next response and clears the error', async () => {
    const { doc, id, group } = blank();
    const notes = {
      [id]: { text: 'subject', highlight: true },
      [group]: { text: 'clause', highlight: false },
    };
    const save = vi
      .spyOn(api, 'saveNote')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(notes);
    inspect(doc, id, 'sentence');
    const note = screen.getByLabelText('Note');
    fireEvent.blur(note);
    expect(save).not.toHaveBeenCalled();
    change(note, 'subject');
    fireEvent.blur(note);
    expect(await screen.findByText('Could not save the note: offline')).toBeTruthy();
    expect(useDoc.getState().notes[id]).toEqual({ text: 'subject', highlight: false });
    await act(async () => {
      fireEvent.click(screen.getByRole('switch'));
    });
    expect(save).toHaveBeenLastCalledWith('sentence', id, notes[id]);
    expect(useDoc.getState().notes).toEqual(notes);
    expect(screen.queryByText(/Could not save/)).toBeNull();
  });

  it('does not replace another sentence’s notes when an earlier save completes', async () => {
    const { doc, id } = blank();
    const response = Promise.resolve({ [id]: { text: '', highlight: true } });
    const save = vi.spyOn(api, 'saveNote').mockReturnValue(response);
    const { unmount } = inspect(doc, id, 'first');
    fireEvent.click(screen.getByRole('switch'));
    unmount();
    const next = { 'ex01:n1': { text: 'verb', highlight: false } };
    loadDoc('second', ex01, {}, {}, next);
    expect(save).toHaveBeenCalledOnce();
    await response;
    expect(useDoc.getState().notes).toEqual(next);
  });
});

describe('Inspector relations and advisories', () => {
  it('names both ends of incoming and outgoing relations, removes one, then starts a link here', () => {
    const { doc, id } = blank();
    doc.relations = {
      governor: {
        id: 'governor',
        type: 'rel/amil',
        from: { abstract: 'abstract/ibtida' },
        to: { node: id },
      },
      reference: {
        id: 'reference',
        type: 'rel/marji',
        from: { node: id },
        to: { context: 'speaker' },
      },
      other: {
        id: 'other',
        type: 'user/see_also',
        from: { node: id },
        to: { external: { doc: 'other' } },
      },
    };
    inspect(doc, id);
    expect(screen.getByText('العامل والمعمول: الابتداء ← زيد')).toBeTruthy();
    expect(screen.getByText('مرجع الضمير: زيد ← speaker')).toBeTruthy();
    expect(screen.getByText('see also: زيد ← …')).toBeTruthy();
    fireEvent.click(button('Remove the relation user/see_also'));
    expect(Object.keys(live().doc.relations)).toEqual(['governor', 'reference']);
    expect(screen.queryByText(/see also:/)).toBeNull();
    fireEvent.click(button('Add a relation from here'));
    expect(useUi.getState()).toMatchObject({ tool: 'relate', pending: id });
  });

  it('flags a missing predicate as a fit warning on the nominal sentence', () => {
    const { doc, group, id } = blank();
    const edgeId = core.makeView(doc).parentOf.get(id)?.child.edge.id as string;
    const sentence = core.applyOp(doc, {
      op: 'batch',
      label: 'nominal sentence',
      ops: [
        { op: 'construction.set', nodeId: group, construction: 'cx/jumla_ismiyya' },
        { op: 'role.set', edgeId, role: 'role/mubtada' },
      ],
    }).doc;
    inspect(sentence, group);
    const warning = screen.getByText('Check fit').closest('li') as HTMLElement;
    expect(within(warning).getByText('جملة اسمية usually has a خبر.')).toBeTruthy();
  });

  it('explains a custom role and lets the learner override the edge advisory with or without a reason', () => {
    const { doc, id } = blank();
    const edgeId = core.makeView(doc).parentOf.get(id)?.child.edge.id as string;
    const custom = core.applyOp(doc, { op: 'role.set', edgeId, role: 'user/my_role' }).doc;
    inspect(custom, id);
    expect(button('my role')).toBeTruthy();
    expect(screen.getByText(/my role is a custom role/)).toBeTruthy();
    expect(screen.queryByText('Check fit')).toBeNull();
    change(screen.getByLabelText('Reason (optional)'), '  teacher’s label  ');
    fireEvent.click(button('I mean this'));
    expect(screen.getByText('Overridden: teacher’s label')).toBeTruthy();
    const overrides = () => live().parentOf.get(id)?.child.edge.overrides;
    expect(overrides()).toMatchObject([{ rule: 'user/my_role#custom', reason: 'teacher’s label' }]);
    fireEvent.click(button('Undo override'));
    expect(overrides()).toBeUndefined();
    change(screen.getByLabelText('Reason (optional)'), '   ');
    fireEvent.click(button('I mean this'));
    expect(screen.getByText('Overridden')).toBeTruthy();
    expect(overrides()?.[0]).not.toHaveProperty('reason');
  });
});

describe('Inspector opened from an alternatives marker', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const heading = () => screen.getByRole('heading', { name: 'Alternatives (وجوه)' });

  it('puts the choices first and reveals their heading in the phone sheet', () => {
    vi.useFakeTimers();
    loadDoc(null, ex02);
    render(
      <Inspector
        view={live()}
        id="ex02:n7"
        section="alternatives"
        sheet={{ state: 'enter', side: false }}
      />,
    );
    const title = heading();
    expect(document.activeElement).toBe(title);
    expect(screen.getAllByRole('heading', { level: 3 })[0]).toBe(title);
    title.scrollIntoView = vi.fn();
    act(() => vi.advanceTimersToNextFrame());
    expect(title.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  });

  it.each([true, false])(
    'waits for the desktop card to grow and scrolls the choices only while focused (focus retained: %s)',
    (focused) => {
      vi.useFakeTimers();
      let resize: () => void;
      vi.stubGlobal(
        'ResizeObserver',
        class {
          callback: () => void;
          constructor(callback: () => void) {
            this.callback = callback;
          }
          observe(element: Element) {
            if (element.matches('[data-panel="inspector"]')) resize = this.callback;
          }
          disconnect() {}
        },
      );
      loadDoc(null, ex02);
      render(
        <Collapse state="enter" panel="inspector">
          <Inspector view={live()} id="ex02:n7" section="alternatives" />
        </Collapse>,
      );
      const title = heading();
      expect(document.activeElement).toBe(title);
      const choices = title.closest('section') as HTMLElement;
      const panel = title.closest('[data-panel="inspector"]') as HTMLElement;
      choices.scrollIntoView = vi.fn();
      vi.spyOn(choices, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 600, 200));
      act(() => vi.advanceTimersToNextFrame());
      expect(choices.scrollIntoView).not.toHaveBeenCalled();
      if (!focused) button('فاعل مقدم').focus();
      vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 600, 400));
      act(() => resize());
      expect(choices.scrollIntoView).toHaveBeenCalledTimes(focused ? 1 : 0);
    },
  );
});

describe('Inspector alternatives and readings', () => {
  it('adds another role, switches back and removes the alternative but not the last choice', () => {
    const { doc, id } = blank();
    inspect(doc, id);
    expect(button('Add role alternative').disabled).toBe(true);
    change(select('Same words, another role'), 'role/fail');
    fireEvent.click(button('Add role alternative'));
    expect(live().parentOf.get(id)?.child.role).toBe('role/fail');
    expect(screen.getByRole('button', { name: 'فاعل', pressed: true })).toBeTruthy();
    fireEvent.click(button('Alternative 1'));
    expect(live().parentOf.get(id)?.child.role).toBeNull();
    const row = button('فاعل').closest('li') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Remove this alternative' }));
    expect(button('Alternative 1').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Remove this alternative' })).toBeNull();
  });

  it('selects a fresh analysis of a group with the same words but independent edges', () => {
    const { doc, group } = blank('زيد قام');
    inspect(doc, group);
    const before = core.partsInOrder(live());
    fireEvent.click(button('Add another analysis of this group'));
    const after = core.partsInOrder(live());
    expect(after.map((p) => p.id)).toEqual(before.map((p) => p.id));
    expect(after[0]?.parentId).not.toBe(group);
    expect(after[0]?.edge?.id).not.toBe(before[0]?.edge?.id);
    expect(live().doc.nodes[group]).toEqual(doc.nodes[group]);
  });

  it('saves the selected, named alternative as a new reading, rejecting blank names', () => {
    inspect(ex02, 'ex02:n7');
    expect(button('مبتدأ وخبره جملة فعلية').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('فاعل مقدم'));
    const name = screen.getByLabelText<HTMLInputElement>('Save these choices as a reading');
    change(name, '   ');
    expect(button('Save reading').disabled).toBe(true);
    fireEvent.submit(name.form as HTMLFormElement);
    expect(useDoc.getState().readingId).toBe('ex02:rd18');
    expect(useDoc.getState().past).toHaveLength(0);
    change(name, '  My Kufan reading  ');
    fireEvent.click(button('Save reading'));
    const { doc, readingId, select } = useDoc.getState();
    expect(doc?.readings?.[readingId as string]).toMatchObject({
      label: 'My Kufan reading',
      select: { 'ex02:c13': 'ex02:a15' },
    });
    expect(select).toEqual({});
    expect(live().selection).toEqual({ 'ex02:c13': 'ex02:a15' });
    expect(name.value).toBe('');
  });

  it('keeps the previous selection and draft reading name when integrity checks refuse edits', () => {
    // A dangling relation endpoint makes both edits invalid.
    const doc = {
      ...ex02,
      relations: {
        ...ex02.relations,
        broken: {
          id: 'broken',
          type: 'rel/marji',
          from: { node: 'ex02:n1' },
          to: { node: 'missing' },
        },
      },
    };
    inspect(doc, 'ex02:n7');
    fireEvent.click(button('Add another analysis of this group'));
    expect(useUi.getState().refusal).toContain('missing');
    expect(useDoc.getState().select).toEqual({});
    const name = screen.getByLabelText<HTMLInputElement>('Save these choices as a reading');
    change(name, 'Unsaved');
    fireEvent.click(button('Save reading'));
    expect(useUi.getState().refusal).toContain('reading.set');
    expect(useDoc.getState().readingId).toBe('ex02:rd18');
    expect(name.value).toBe('Unsaved');
  });
});
