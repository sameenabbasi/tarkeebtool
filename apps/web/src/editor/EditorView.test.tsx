import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  type AnalysisDoc,
  applyOp,
  docStatus,
  historyFromLog,
  type Measure,
  makeView,
  newDoc,
  scene,
} from '@tarkeeb/core';
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { api } from '../app/api.ts';
import { examples } from '../app/examples.ts';
import { useDiagramView } from '../render/follow.ts';
import { loadMeasure } from '../render/measure.ts';
import { MEDIA } from '../ui/breakpoints.ts';
import { download } from '../ui/download.ts';
import { ADVANCE_PAUSE, DUR, TOAST_HOLD } from '../ui/motion.ts';
import { EditorView } from './EditorView.tsx';
import { resetFlow, useFlow } from './label/runtime.ts';
import { resetPass } from './sarf/passRuntime.ts';
import { loadDoc, useDoc, useUi } from './store.ts';
import { useAutosave } from './useAutosave.ts';

// jsdom has no canvas fonts or layout. Give the real diagram and SVG export the same metrics.
vi.mock('../render/measure.ts', () => {
  const width = (text: string) => 10 * text.length;
  const measure: Measure = { sentence: width, typeChip: width, roleChip: width, label: width };
  const sizes = { compact: { size: 'compact', measure }, standard: { size: 'standard', measure } };
  return {
    loadMeasure: async () => measure,
    useMeasure: (size: keyof typeof sizes) => sizes[size],
  };
});
vi.mock('../render/fonts.ts', () => ({ embeddedAmiriCss: async () => '' }));
vi.mock('../ui/download.ts', () => ({ download: vi.fn() }));

const ex01 = examples.ex01 as AnalysisDoc;
const ex02 = examples.ex02 as AnalysisDoc;
const student = 'الطَّالِبُ';
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const dialog = (name: string | RegExp) => screen.getByRole('dialog', { name });
const openActions = () => {
  click('More actions');
  return within(dialog('More actions'));
};
const chooseAction = (name: string) => fireEvent.click(openActions().getByRole('button', { name }));
const diagram = () => screen.getByTestId('diagram-host');
const tile = (word: string) =>
  within(diagram()).getByRole('button', { name: new RegExp(`^${word}(,|$)`) });
const focus = (el: HTMLElement) => act(() => el.focus());
const tick = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(api, 'roleUsage').mockResolvedValue({});
  useUi.setState(useUi.getInitialState());
  useDoc.setState(useDoc.getInitialState());
  useFlow.setState(useFlow.getInitialState());
  useDiagramView.setState(useDiagramView.getInitialState());
});

afterEach(() => {
  resetPass();
  resetFlow();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function Path() {
  return <output>{useLocation().pathname}</output>;
}

function editor(
  doc: AnalysisDoc | null,
  { device = 'desktop', book = false, reduced = true } = {},
) {
  const phone = device === 'phone' || device === 'landscape';
  const media: Record<string, boolean> = {
    [MEDIA.reducedMotion]: reduced,
    [MEDIA.touch]: device !== 'desktop',
    [MEDIA.compact]: device === 'phone',
    [MEDIA.short]: device === 'landscape',
  };
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: media[query] ?? false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, phone ? 320 : 960, 64),
  );
  if (doc) loadDoc(book ? 'sentence-id' : null, doc);
  return render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <EditorView
          place={{
            label: 'Practice',
            line: 'Sentence 2 of 3',
            title: 'Sentence 2',
            index: 2,
            size: 3,
          }}
          book={book ? { slug: 'practice', position: 2 } : null}
          prevHref={book ? '/practice/1' : null}
          nextHref={book ? '/practice/3' : null}
        />
        <Path />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('EditorView: cursor and tools', () => {
  it('waits for the document, then follows the previous and next sentence shortcuts', () => {
    editor(null, { book: true });
    expect(screen.queryByRole('main')).toBeNull();
    act(() => loadDoc('sentence-id', ex01));
    expect(screen.getByText('Complete')).toBeTruthy();
    expect(screen.queryByText('Sentence complete.')).toBeNull();
    fireEvent.keyDown(document.body, { key: '[' });
    expect(screen.getByText('/practice/1')).toBeTruthy();
    fireEvent.keyDown(document.body, { key: ']' });
    expect(screen.getByText('/practice/3')).toBeTruthy();
  });

  it('retries a failed save from the sentence card without losing the edit or focus', async () => {
    const save = vi
      .spyOn(api, 'saveAnalysis')
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(async (sentenceId, doc, log) => ({
        sentenceId,
        doc,
        status: docStatus(doc),
        history: historyFromLog(log),
        lastSeq: log.at(-1)?.seq ?? 0,
        vocab: {},
        notes: {},
        updatedAt: null,
      }));
    editor(newDoc('زيد'), { book: true });
    const client = new QueryClient();
    client.setQueryData(['me'], { user: { id: 'alice' } });
    renderHook(() => useAutosave('sentence-id'), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    fireEvent.click(tile('زيد'));
    click('اسم');
    click('Skip');
    await tick(600);
    expect(screen.getByRole('alert').textContent).toBe('Not saved: offline');
    click('Retry save');
    await tick();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Sentence 2' }));
    expect(tile('زيد').getAttribute('aria-label')).toBe('زيد, اسم');
  });

  it('returns focus to the cursor after Keys, but never steals it from a modal or the toolbar', async () => {
    // jsdom supplies <dialog> but not showModal().
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
      };
      onTestFinished(() => {
        Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
      });
    }
    editor(ex01, { reduced: false });
    const word = tile(student);
    focus(word);
    fireEvent.keyDown(word, { key: '?', code: 'Slash', shiftKey: true });
    const keys = dialog('Keys');
    act(() => (document.activeElement as HTMLElement).blur());
    await tick(DUR.fast);
    expect(document.activeElement).not.toBe(word);
    fireEvent.click(within(keys).getByRole('button', { name: 'Close' }));
    await tick(DUR.normal);
    expect(document.activeElement).toBe(word);
    chooseAction('Notes');
    await tick(DUR.fast);
    expect(document.activeElement).toBe(button('More actions'));
    expect(screen.getByRole('region', { name: `Notes for ${student}` })).toBeTruthy();
    chooseAction('Notes');
    await tick(DUR.fast + DUR.normal);
    expect(screen.queryByRole('region', { name: /^Notes for/ })).toBeNull();
  });

  it('labels a word, edits its role from More and clears selection on the background', async () => {
    editor(newDoc('زيد'));
    expect(openActions().queryByRole('button', { name: 'Edit role' })).toBeNull();
    click('More actions');
    focus(tile('زيد'));
    expect(openActions().queryByRole('button', { name: 'Notes' })).toBeNull();
    click('More actions');
    fireEvent.click(tile('زيد'));
    fireEvent.click(within(dialog('Choose the type of زيد')).getByRole('button', { name: 'اسم' }));
    expect(tile('زيد').getAttribute('aria-label')).toBe('زيد, اسم');
    fireEvent.click(
      within(dialog('Choose the label of زيد')).getByRole('button', { name: 'Skip' }),
    );
    await tick(DUR.fast + ADVANCE_PAUSE);
    expect(screen.getByText('1 of 1 parts labelled')).toBeTruthy();
    chooseAction('Edit role');
    const search = within(dialog('Choose the role of زيد')).getByRole('combobox');
    expect(document.activeElement).toBe(search);
    fireEvent.keyDown(search, { key: 'Escape' });
    await tick(DUR.fast);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button('More actions'));
    fireEvent.pointerDown(diagram());
    expect(openActions().queryByRole('button', { name: 'Edit role' })).toBeNull();
    click('More actions');
    focus(button(/^Group التركيب/));
    expect(screen.getByText('label the sentence')).toBeTruthy();
  });

  it('keeps the type-change warning and Undo available on the card after the picker closes', () => {
    editor(ex01);
    const word = tile(student);
    focus(word);
    fireEvent.keyDown(word, { key: '2', code: 'Digit2' });
    const picker = within(dialog(`Choose the label of ${student}`));
    const card = within(screen.getByRole('main'));
    expect(card.queryByRole('button', { name: 'Undo last label' })).toBeNull();
    fireEvent.click(picker.getByRole('button', { name: 'Close' }));
    expect(card.getByText(/^Changing the word type cleared the previous role/)).toBeTruthy();
    expect(tile(student).getAttribute('aria-label')).toBe(`${student}, فعل`);
    fireEvent.click(card.getByRole('button', { name: 'Undo last label' }));
    expect(tile(student).getAttribute('aria-label')).toBe(`${student}, اسم, فاعل`);
    expect(card.queryByText(/^Changing the word type/)).toBeNull();
  });

  it('does not reopen a word when a Role click arrives after deselection', () => {
    editor(ex01);
    focus(tile(student));
    const role = openActions().getByRole('button', { name: 'Edit role' });
    expect(role.hasAttribute('disabled')).toBe(false);
    // Both inputs arrive before React has removed the word-specific action.
    act(() => {
      fireEvent.pointerDown(diagram());
      fireEvent.click(role);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(openActions().queryByRole('button', { name: 'Edit role' })).toBeNull();
  });

  it('cuts a suffix, opens the first new part and can undo and redo the split', () => {
    editor(newDoc('ذهبت من'));
    click('Split');
    expect(screen.getByText(/^Split: click a word/)).toBeTruthy();
    fireEvent.click(tile('ذهبت'));
    expect(dialog('Split ذهبت into parts')).toBeTruthy();
    click(/^Make part/);
    expect(tile('ت')).toBeTruthy();
    click('Close split');
    expect(dialog('Choose the type of ذهب')).toBeTruthy();
    click('Undo');
    expect(tile('ذهبت')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    click('Redo');
    expect(tile('ذهب')).toBeTruthy();
    expect(tile('ت')).toBeTruthy();
  });

  it.each(['desktop', 'phone'])(
    'discards a closing split menu when changing to a shorter sentence on %s',
    (device) => {
      editor(newDoc('من البيت'), { device, reduced: false });
      click('Split');
      fireEvent.click(tile('البيت'));
      expect(dialog('Split البيت into parts')).toBeTruthy();
      act(() => {
        loadDoc(null, newDoc('زيد'));
        useUi.getState().reset();
        resetFlow();
      });
      expect(tile('زيد')).toBeTruthy();
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );

  it('ignores a late cut after the document unloads', () => {
    editor(newDoc('ذهبت'));
    click('Split');
    fireEvent.click(tile('ذهبت'));
    const cut = button(/^Make part/);
    act(() => {
      useDoc.setState({ doc: null });
      fireEvent.click(cut);
    });
    expect(screen.queryByRole('main')).toBeNull();
    expect(useDoc.getState().unsaved).toEqual([]);
  });

  it('inserts an implicit word and offers removal rather than splitting on its cursor', () => {
    editor(newDoc('ذهب'));
    chooseAction('Add an implied word');
    expect(screen.getByText(/^Click a word to add/)).toBeTruthy();
    fireEvent.click(tile('ذهب'));
    const menu = dialog(/^Add an implicit word/);
    fireEvent.change(within(menu).getByRole('combobox'), { target: { value: 'كائن' } });
    fireEvent.click(within(menu).getByRole('option', { name: /^\(كائن\) محذوف/ }));
    focus(button(/^\(كائن\)/));
    expect(screen.getByText('remove')).toBeTruthy();
    chooseAction('Erase');
    expect(screen.queryByRole('button', { name: /^\(كائن\)/ })).toBeNull();
    fireEvent.pointerDown(diagram());
    chooseAction('Erase');
    expect(screen.getByText(/^Erase: click a part/)).toBeTruthy();
  });

  it('shows the relation source until a target is chosen and drops the arc cursor on undo', () => {
    editor(newDoc('زيد هو'));
    chooseAction('Relate');
    expect(screen.getByText(/^Relate: click a part/)).toBeTruthy();
    fireEvent.click(tile('هو'));
    expect(screen.getByText(/move to the target \(or click it\)/).textContent).toContain('هو');
    fireEvent.click(tile('زيد'));
    const menu = dialog('Relation from هو to زيد');
    fireEvent.click(within(menu).getByRole('option', { name: 'مرجع الضمير' }));
    click('Relation مرجع الضمير');
    expect(screen.getByText(/remove the relation/)).toBeTruthy();
    click('Undo');
    expect(screen.queryByRole('button', { name: 'Relation مرجع الضمير' })).toBeNull();
    expect(screen.getByText('first word')).toBeTruthy();
  });
});

const slot = {
  op: 'slot.add',
  parentId: 'ex01:n5',
  role: 'role/mudaf_ilayh',
  edgeId: 'extra',
} as const;
const withSlot = applyOp(ex01, slot).doc;

describe('EditorView: building and inspecting groups', () => {
  it.each(['desktop', 'tablet', 'phone'])(
    'offers presets and grouping for the picked words on %s',
    (device) => {
      editor(newDoc('من البيت'), { device });
      click('Group');
      if (device === 'desktop') expect(screen.getByText(/^Group: click the parts/)).toBeTruthy();
      else expect(screen.getByText('Tap the words that go together.')).toBeTruthy();
      fireEvent.click(tile('من'));
      fireEvent.click(tile('البيت'));
      if (device === 'desktop')
        expect(screen.getByText(/^Selected/).textContent).toContain('من · البيت');
      const actions = () =>
        device === 'phone'
          ? within(screen.getByRole('toolbar', { name: 'Picking words' }))
          : within(screen.getByRole('main'));
      fireEvent.click(actions().getByRole('button', { name: 'Preset…' }));
      const presets = dialog('Apply a preset to the picked parts');
      expect(presets.textContent).toContain('من · البيت');
      fireEvent.click(within(presets).getByRole('button', { name: 'Close' }));
      fireEvent.click(actions().getByRole('button', { name: 'Group them' }));
      const group = dialog(/^Choose the construction of the group من البيت/);
      fireEvent.click(within(group).getByRole('option', { name: 'جار ومجرور' }));
      expect(dialog(/^Choose the role of the group من البيت/)).toBeTruthy();
      expect(button(/^Group جار ومجرور/)).toBeTruthy();
    },
  );

  it('explains which slot to fill and inspects its owning group, then forgets it after undo', () => {
    editor(ex01);
    act(() => {
      useDoc.getState().apply(slot);
    });
    click('Empty slot: مضاف إليه');
    expect(screen.getByText(/^Move to the part or group/).textContent).toContain('مضاف إليه');
    chooseAction('Inspector');
    expect(screen.getByRole('region', { name: 'Inspector for كِتَابَ النَّحْوِ' })).toBeTruthy();
    // A document change outside the toolbar must invalidate a vanished cursor too.
    act(() => useDoc.getState().undo());
    expect(screen.queryByRole('region', { name: /^Inspector for/ })).toBeNull();
    expect(screen.queryByText(/^Move to the part or group/)).toBeNull();
    expect(openActions().queryByRole('button', { name: 'Inspector' })).toBeNull();
  });

  it('refuses a circular fill without losing the slot and accepts a different part', () => {
    editor(withSlot);
    click(/^Empty slot/);
    click(/^Group مركب إضافي/);
    expect(screen.getByRole('alert').textContent).toMatch(
      /would break the analysis's data .*so it was not made/,
    );
    click(/^Empty slot/);
    fireEvent.click(tile(student));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(button(`Role for ${student}: مضاف إليه`)).toBeTruthy();
  });

  it('announces completion and focuses Next when the last group role is set', async () => {
    const incomplete = applyOp(ex01, { op: 'role.set', edgeId: 'ex01:e11', role: null }).doc;
    editor(incomplete, { book: true });
    const group = button(/^Group مركب إضافي/);
    focus(group);
    expect(openActions().queryByRole('button', { name: 'Edit role' })).toBeNull();
    click('More actions');
    focus(group);
    fireEvent.keyDown(group, { key: 'r', code: 'KeyR' });
    const menu = dialog(/^Choose the role of the group/);
    fireEvent.click(within(menu).getByRole('option', { name: 'مفعول به' }));
    expect(screen.getByText('Sentence complete.')).toBeTruthy();
    await tick(DUR.fast);
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Next sentence' }));
    click(/^Role of the group مركب إضافي/);
    expect(dialog(/^Choose the role of the group كِتَابَ النَّحْوِ/)).toBeTruthy();
  });

  it('keeps focus in the role menu when choosing a construction completes the analysis', async () => {
    const incomplete = applyOp(ex01, {
      op: 'construction.set',
      nodeId: 'ex01:n5',
      construction: null,
    }).doc;
    editor(incomplete, { book: true });
    click(/^Group التركيب/);
    const menu = dialog(/^Choose the construction/);
    fireEvent.click(within(menu).getByRole('option', { name: 'مركب إضافي' }));
    expect(screen.getByText('Complete')).toBeTruthy();
    await tick(DUR.fast);
    expect(dialog(/^Choose the role/).contains(document.activeElement)).toBe(true);
  });

  async function dragStudentToIdafa() {
    editor(ex01);
    const measure = (await loadMeasure()) as Measure;
    const target = scene(ex01, measure, makeView(ex01), { minWidth: 960 }).brackets.find(
      (b) => b.nodeId === 'ex01:n5',
    );
    if (!target) throw new Error('Missing idafa bracket');
    const host = diagram();
    host.setPointerCapture = vi.fn();
    fireEvent.pointerDown(tile(student), { button: 0, pointerId: 1 });
    fireEvent.pointerMove(host, { pointerId: 1, clientX: target.x1, clientY: target.y });
    expect(screen.getByText('Drop to move into مركب إضافي')).toBeTruthy();
    return () => fireEvent.pointerUp(host, { pointerId: 1 });
  }

  it('moves a word into a group by dragging, clearing its old role, and undo restores it', async () => {
    const drop = await dragStudentToIdafa();
    drop();
    expect(tile(student).getAttribute('aria-label')).not.toContain('فاعل');
    click('Undo');
    expect(tile(student).getAttribute('aria-label')).toContain('فاعل');
  });

  it('does not edit a document that unloaded during a drag', async () => {
    const drop = await dragStudentToIdafa();
    act(() => {
      useDoc.setState({ doc: null });
      drop();
    });
    expect(screen.queryByRole('main')).toBeNull();
    expect(useDoc.getState().unsaved).toEqual([]);
  });

  it('switches readings and opens the chosen alternative in the inspector', () => {
    editor(ex02);
    const reading = screen.getByRole('combobox', { name: 'Reading' });
    const kufan = within(reading).getByRole('option', { name: 'Kufan' }) as HTMLOptionElement;
    fireEvent.change(reading, { target: { value: kufan.value } });
    expect(button('Role for زَيْدٌ: فاعل مقدم')).toBeTruthy();
    click('Alternative analyses');
    expect(screen.getByRole('region', { name: /^Inspector for/ }).textContent).toContain(
      'Alternatives',
    );
  });
});

const more = (name: RegExp) => {
  click('More');
  fireEvent.click(within(dialog('More')).getByRole('button', { name }));
};

const wordDoc = () => {
  const doc = newDoc('زيد');
  const word = Object.values(doc.nodes).find((n) => n.kind === 'leaf');
  if (!word) throw new Error('Missing word');
  return applyOp(doc, { op: 'class.set', nodeId: word.id, wordClass: 'class/ism' }).doc;
};

describe('EditorView: word forms', () => {
  it('keeps focus on the word form when the background is pressed, but yields to a role chip', async () => {
    editor(ex01);
    chooseAction('Word forms');
    const pass = dialog(/^Word forms of قَرَأَ/);
    expect(screen.getByText('Pick its form:')).toBeTruthy();
    focus(button('More actions'));
    fireEvent.pointerDown(diagram());
    expect(pass.contains(document.activeElement)).toBe(true);
    click(/^Role for قَرَأَ:/);
    await tick();
    expect(dialog('Choose the role of قَرَأَ')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: /^Word forms/ })).toBeNull();
    expect(
      openActions().getByRole('button', { name: 'Word forms' }).getAttribute('aria-pressed'),
    ).toBe('false');
  });

  it.each(['desktop', 'phone'])(
    'offers the right instructions during and after the pass on %s',
    async (device) => {
      editor(wordDoc(), { device, reduced: false });
      if (device === 'phone') {
        more(/^Word forms/);
        expect(screen.getByText('Tap its form, or Skip.')).toBeTruthy();
      } else chooseAction('Word forms');
      const pass = dialog('Word forms of زيد');
      fireEvent.click(within(pass).getByRole('button', { name: /^Skip/ }));
      await tick(DUR.fast + ADVANCE_PAUSE);
      await tick(DUR.brisk);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(within(screen.getByRole('main')).getByText(/^Word forms: done\./).textContent).toBe(
        device === 'desktop' ? 'Word forms: done. t starts again.' : 'Word forms: done.',
      );
      expect(screen.getByText('1 of 1 parts labelled')).toBeTruthy();
    },
  );
});

describe('EditorView: phone tools and sheets', () => {
  it('puts a waiting tool down on a second tap and shows the source until Cancel', () => {
    editor(newDoc('من البيت'), { device: 'phone' });
    click('Split');
    expect(screen.getByText(/^Split: tap a word/)).toBeTruthy();
    click('Split');
    expect(button('Split').getAttribute('aria-pressed')).toBe('false');
    click('Relate');
    fireEvent.click(tile('من'));
    expect(screen.getByText(/tap the target/).textContent).toContain('من');
    const chip = screen.getByRole('toolbar', { name: 'relate mode' });
    expect(chip.textContent).toContain('من');
    fireEvent.click(within(chip).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('toolbar', { name: 'relate mode' })).toBeNull();
    expect(button('Relate').getAttribute('aria-pressed')).toBe('false');
  });

  it('shows an unnamed slot as a question mark and fills it with the tapped part', () => {
    editor(applyOp(withSlot, { op: 'role.set', edgeId: 'extra', role: null }).doc, {
      device: 'phone',
    });
    click('Empty slot: ؟');
    expect(screen.getByText(/^Tap the part or group/).textContent).toContain('؟');
    expect(screen.getByRole('toolbar', { name: 'fill mode' }).textContent).toContain('؟');
    fireEvent.click(tile(student));
    expect(screen.queryByRole('button', { name: /^Empty slot/ })).toBeNull();
    expect(screen.queryByRole('toolbar', { name: 'fill mode' })).toBeNull();
  });

  it('goes directly from a cut to labelling and keeps the sheet up during the advance', async () => {
    editor(newDoc('ذهبت من'), { device: 'phone', reduced: false });
    const bar = screen.getByRole('toolbar', { name: 'Analysis tools' });
    click('Split');
    fireEvent.click(tile('ذهبت'));
    expect(dialog('Split ذهبت into parts')).toBeTruthy();
    click('Make part');
    const type = dialog('Choose the type of ذهب');
    fireEvent.click(within(type).getByRole('button', { name: 'فعل' }));
    expect(tile('ذهب').getAttribute('aria-label')).toBe('ذهب, فعل');
    const label = within(dialog('Choose the label of ذهب'));
    expect(label.getByRole('group', { name: 'الإعراب' })).toBeTruthy();
    expect(label.getByRole('group', { name: 'الصرف' })).toBeTruthy();
    fireEvent.click(label.getByRole('button', { name: 'Skip' }));
    expect(bar.hasAttribute('inert')).toBe(true);
    await tick(DUR.fast + ADVANCE_PAUSE);
    const suffix = dialog('Choose the type of ت');
    expect(within(suffix).getByRole('button', { name: 'Leave out' })).toBeTruthy();
    fireEvent.click(within(suffix).getByRole('button', { name: 'Close' }));
    await tick(DUR.brisk);
    expect(bar.hasAttribute('inert')).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('leaves the rail available beside a landscape sheet and dismisses the menu for overview', async () => {
    editor(ex01, { device: 'landscape' });
    const rail = screen.getByRole('toolbar', { name: 'Analysis tools' });
    expect(rail.getAttribute('aria-orientation')).toBe('vertical');
    click(/^Role for قَرَأَ:/);
    expect(dialog(/^Choose the role/)).toBeTruthy();
    expect(rail.hasAttribute('inert')).toBe(false);
    click(/^Overview:/);
    await tick(DUR.normal);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Tap a word to zoom back to it.')).toBeTruthy();
  });

  it('dismisses a word forms pass for overview even without a label menu', async () => {
    editor(ex01, { device: 'phone' });
    more(/^Word forms/);
    expect(dialog(/^Word forms of/)).toBeTruthy();
    click(/^Overview:/);
    await tick(DUR.normal);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button('Zoom back')).toBeTruthy();
  });

  it('keeps the sheet up for the next unfinished group', async () => {
    const incomplete = applyOp(ex01, { op: 'role.set', edgeId: 'ex01:e11', role: null }).doc;
    editor(incomplete, { device: 'phone', reduced: false });
    click('Group');
    fireEvent.click(tile('قَرَأَ'));
    fireEvent.click(tile(student));
    const chip = screen.getByRole('toolbar', { name: 'Picking words' });
    fireEvent.click(within(chip).getByRole('button', { name: 'Group them' }));
    fireEvent.click(screen.getByRole('option', { name: 'جملة فعلية' }));
    fireEvent.click(screen.getByRole('option', { name: 'جملة ابتدائية' }));
    expect(screen.getByRole('toolbar', { name: 'Analysis tools' }).hasAttribute('inert')).toBe(
      true,
    );
    await tick(DUR.fast + ADVANCE_PAUSE);
    expect(dialog(/^Choose the role of the group كِتَابَ النَّحْوِ/)).toBeTruthy();
  });

  it('allows a sentence to unload with an empty slot still waiting', () => {
    editor(withSlot, { device: 'phone' });
    click(/^Empty slot/);
    expect(screen.getByRole('toolbar', { name: 'fill mode' }).textContent).toContain('مضاف إليه');
    act(() => useDoc.setState({ doc: null }));
    expect(screen.queryByRole('toolbar', { name: 'fill mode' })).toBeNull();
    expect(screen.queryByRole('main')).toBeNull();
  });

  it('shows Notes and Inspector for the selected part through More', () => {
    editor(ex01, { device: 'phone' });
    click('More');
    expect(button(/Notes.*Tap a word first/).hasAttribute('disabled')).toBe(true);
    click('Close');
    focus(tile(student));
    more(/^Notes/);
    expect(dialog(`Notes for ${student}`).getAttribute('aria-modal')).toBe('true');
    click('Close the notes');
    more(/^Inspector/);
    expect(
      within(dialog(`Inspector for ${student}`)).getByRole('combobox', { name: 'Class' }),
    ).toBeTruthy();
  });

  it('changes the reading from More and reveals the relation arcs', () => {
    editor(ex02, { device: 'phone' });
    more(/^Reading/);
    fireEvent.click(screen.getByRole('radio', { name: 'Kufan' }));
    expect(button('Role for زَيْدٌ: فاعل مقدم')).toBeTruthy();
    more(/^Reading/);
    fireEvent.click(screen.getByRole('radio', { name: 'Basran' }));
    more(/^Relations/);
    expect(within(diagram()).getAllByRole('button', { name: /^Relation / })).toHaveLength(2);
  });
});

describe('EditorView: exports', () => {
  it('downloads the document, the generated text with notes, and the diagram as folded', async () => {
    editor(ex01, { book: true });
    act(() => useDoc.getState().setNotes({ 'ex01:n2': { text: 'A student', highlight: false } }));
    const save = async (name: RegExp) => {
      click('Export');
      fireEvent.click(screen.getByRole('menuitem', { name }));
      await tick();
    };
    await save(/^Analysis/);
    expect(download).toHaveBeenCalledWith(
      'sentence-2.json',
      `${JSON.stringify(ex01, null, 2)}\n`,
      'application/json',
    );
    await save(/^Generated text/);
    expect(download).toHaveBeenCalledWith(
      'sentence-2.txt',
      expect.stringContaining(`${student}: A student`),
      'text/plain;charset=utf-8',
    );
    click(/^Collapse group مركب إضافي/);
    for (const [name, file] of [
      [/^Diagram, light/, 'sentence-2.svg'],
      [/^Diagram, dark/, 'sentence-2-dark.svg'],
    ] as const) {
      await save(name);
      expect(download).toHaveBeenLastCalledWith(
        file,
        expect.stringContaining('كِتَابَ النَّحْوِ'),
        'image/svg+xml',
      );
    }
  });

  it('replaces a copy toast with an export failure and clears it after the hold', async () => {
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Permission denied'));
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    editor(ex01, { device: 'phone' });
    const copy = async () => {
      more(/^Export/);
      click(/^Copy text/);
      await tick();
    };
    await copy();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining(ex01.source.text));
    expect(screen.getByText('Copied the text.')).toBeTruthy();
    await tick(TOAST_HOLD / 2);
    click('Group');
    await copy();
    expect(screen.queryByText('Copied the text.')).toBeNull();
    await tick(TOAST_HOLD / 2);
    expect(screen.getByText('Export failed: Permission denied')).toBeTruthy();
    await tick(TOAST_HOLD / 2);
    expect(screen.queryByText(/Export failed/)).toBeNull();
  });
});
