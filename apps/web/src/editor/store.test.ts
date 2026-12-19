import * as core from '@tarkeeb/core';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { examples } from '../app/examples.ts';
import { currentView, loadDoc, redo, undo, useDoc, useHistory, useUi, useView } from './store.ts';

const doc = useDoc.getState;
const ui = useUi.getState;
const bare = core.newDoc('كتب زيد');
const first = core.partsInOrder(core.makeView(bare))[0]?.id as string;
const verb = core.setClassOp(first, 'class/fiil');

beforeEach(() => {
  useDoc.setState(useDoc.getInitialState(), true);
  useUi.setState(useUi.getInitialState(), true);
});

describe('editor history', () => {
  it('ignores absent edits and empty stacks, before and after a sentence loads', () => {
    const { result } = renderHook(useView);
    expect(result.current).toBeNull();
    expect(currentView()).toBeNull();
    expect(doc().apply(verb)).toBe(false);
    undo();
    redo();
    act(() => loadDoc('s', bare));
    expect(result.current?.doc).toBe(bare);
    expect(currentView()?.doc).toBe(bare);
    expect(doc().apply(null)).toBe(false);
    undo();
    redo();
    expect(doc()).toMatchObject({ doc: bare, lastSeq: 0, unsaved: [] });
  });

  it('replays the inverse and the edit, retaining entries newer than a save in flight', () => {
    loadDoc('s', bare, {}, { lastSeq: 8 });
    const { result } = renderHook(useHistory);
    expect(result.current).toEqual({ canUndo: false, canRedo: false });
    act(() => {
      expect(doc().apply(verb)).toBe(true);
    });
    const labelled = doc().doc;
    expect(labelled?.nodes[first]).toMatchObject({ wordClass: 'class/fiil' });
    expect(result.current).toEqual({ canUndo: true, canRedo: false });
    act(undo);
    expect(doc().doc).toEqual(bare);
    expect(result.current).toEqual({ canUndo: false, canRedo: true });
    act(redo);
    expect(doc().doc).toEqual(labelled);
    expect(result.current).toEqual({ canUndo: true, canRedo: false });
    expect(doc().unsaved).toMatchObject([
      { seq: 9, kind: 'do', op: verb },
      { seq: 10, kind: 'undo', op: verb },
      { seq: 11, kind: 'redo', op: verb },
    ]);
    doc().markSaved(10);
    expect(doc().unsaved.map((e) => e.seq)).toEqual([11]);
  });

  it('refuses an invalid edit without losing redo; a successful replacement clears both', () => {
    loadDoc('s', bare);
    doc().apply(verb);
    undo();
    const before = doc();
    expect(doc().apply(core.setClassOp('removed', 'class/ism'))).toBe(false);
    expect(ui().refusal).toMatch(/not a leaf or implicit node/);
    expect(doc()).toBe(before);
    expect(doc().future).toHaveLength(1);
    expect(doc().apply(core.setClassOp(first, 'class/ism'))).toBe(true);
    expect(ui().refusal).toBeNull();
    expect(doc().future).toEqual([]);
    expect(doc().doc?.nodes[first]).toMatchObject({ wordClass: 'class/ism' });
  });

  it('does not present unexpected engine failures as learner mistakes', () => {
    loadDoc('s', bare);
    const fault = new Error('engine failed');
    const apply = vi.spyOn(core, 'applyOp').mockImplementationOnce(() => {
      throw fault;
    });
    try {
      expect(() => doc().apply(verb)).toThrow(fault);
      expect(ui().refusal).toBeNull();
      expect(doc().unsaved).toEqual([]);
    } finally {
      apply.mockRestore();
    }
  });
});

describe('sentence data outside the edit log', () => {
  it('uses the first reading, lets a pick override it, and clears picks on a reading change', () => {
    loadDoc('s', examples.ex02 as core.AnalysisDoc);
    const { result } = renderHook(useView);
    const active = () => result.current?.relations.map((r) => r.id);
    expect(doc().readingId).toBe('ex02:rd18');
    expect(active()).toEqual(['ex02:r16', 'ex02:r17']);
    act(() => doc().pick('ex02:c13', 'ex02:a15'));
    expect(active()).toEqual([]);
    expect(currentView()?.selection).toEqual(result.current?.selection);
    act(() => doc().setReading('ex02:rd18'));
    expect(doc().select).toEqual({});
    expect(active()).toEqual(['ex02:r16', 'ex02:r17']);
    act(() => doc().setReading('ex02:rd19'));
    expect(active()).toEqual([]);
    expect(doc().unsaved).toEqual([]);
  });

  it('updates vocab and notes separately, then starts a fresh sentence without marks or edits', () => {
    loadDoc('s', bare);
    const vocab = { [first]: { bank: 'fil', entryId: 'v1' } } as const;
    const notes = { [first]: { text: 'review', highlight: true } };
    doc().setVocab(vocab);
    doc().setNotes(notes);
    expect(doc()).toMatchObject({ vocab, notes, past: [], unsaved: [] });
    doc().apply(verb);
    loadDoc(null, core.newDoc('قال'));
    expect(doc().vocab).toEqual({});
    expect(doc().notes).toEqual({});
    expect(doc()).toMatchObject({
      sentenceId: null,
      past: [],
      future: [],
      unsaved: [],
      lastSeq: 0,
    });
  });
});

describe('editor UI', () => {
  it('keeps a one-shot tool’s popover until dismissal, but cancels it when switching tools', () => {
    const popup = { kind: 'implicit', id: first } as const;
    ui().setTool('implicit');
    ui().openPopover(popup);
    ui().endTool();
    expect(ui()).toMatchObject({ tool: 'select', popover: popup });
    ui().closePopover();
    expect(ui().popover).toBeNull();
    ui().openPopover(popup);
    ui().setTool('relate');
    expect(ui().popover).toBeNull();
    ui().setPending(first);
    expect(ui().pending).toBe(first);
    ui().setTool('select');
    expect(ui().pending).toBeNull();
    ui().setFilling('slot');
    expect(ui().filling).toBe('slot');
    ui().setTool('group');
    expect(ui().filling).toBeNull();
  });

  it('toggles individual group picks and clears them together or on tool change', () => {
    ui().togglePick('a');
    ui().togglePick('b');
    expect(ui().picked).toEqual(['a', 'b']);
    ui().togglePick('a');
    expect(ui().picked).toEqual(['b']);
    ui().clearPicked();
    expect(ui().picked).toEqual([]);
    ui().togglePick('c');
    ui().setTool('erase');
    expect(ui().picked).toEqual([]);
  });

  it('keeps notes open as the cursor moves, closing them but not the inspector on deselect', () => {
    ui().select('a');
    ui().toggleNotes();
    ui().toggleInspector(true);
    ui().select('b');
    expect(ui()).toMatchObject({ selected: 'b', notesOpen: true, inspectorOpen: true });
    ui().select(null);
    expect(ui()).toMatchObject({ selected: null, notesOpen: false, inspectorOpen: true });
    ui().toggleNotes(false);
    ui().toggleInspector();
    expect(ui()).toMatchObject({ notesOpen: false, inspectorOpen: false });
  });

  it('shows drawn relation types, all types, or none, without narrowing all when drawing', () => {
    ui().showRelation('rel/amil');
    ui().showRelation('rel/marji');
    expect(ui().relations).toEqual(new Set(['rel/amil', 'rel/marji']));
    ui().toggleAllRelations();
    ui().showRelation('rel/raabit');
    expect(ui().relations).toBe('all');
    ui().toggleAllRelations();
    expect(ui().relations).toEqual(new Set());
  });

  it('resets sentence-local display and save state but retains the edit for repeat', () => {
    const lastEdit = { kind: 'part', type: 'fiil', role: 'role/fiil' } as const;
    ui().setVim({ mode: 'visual', lastEdit });
    ui().toggleCollapsed('a');
    ui().toggleCollapsed('b');
    ui().toggleCollapsed('a');
    ui().setGenerated('sarf');
    ui().setSave({ state: 'saving' });
    expect(ui().collapsed).toEqual(new Set(['b']));
    expect(ui()).toMatchObject({ mode: 'visual', generated: 'sarf', save: { state: 'saving' } });
    ui().reset();
    expect(ui().collapsed).toEqual(new Set());
    expect(ui()).toMatchObject({
      mode: 'normal',
      generated: 'irab',
      save: { state: 'idle' },
      lastEdit,
    });
  });
});
