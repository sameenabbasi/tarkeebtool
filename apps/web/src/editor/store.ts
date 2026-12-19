import {
  type AnalysisDoc,
  applyOp,
  type History,
  type Id,
  type LogEntry,
  makeView,
  type Op,
  OpError,
  type View,
} from '@tarkeeb/core';
import { useMemo } from 'react';
import { create } from 'zustand';
import type { Tool } from './Toolbar.tsx';
import { type LastEdit, NO_VISUAL, type Visual } from './vim.ts';

/** "In a vocab bank" marks for the sentence: leaf node id → bank and entry (from the API). */
export type VocabMarks = Record<Id, { bank: 'ism' | 'fil' | 'harf'; entryId: string }>;

/** The learner's notes and highlights on the diagram (not grammar): node id → note. */
export type DiagramNotes = Record<Id, { text: string; highlight: boolean }>;

interface Step {
  op: Op;
  inverse: Op;
}

/** Each step done, undone or redone becomes a log entry; autosave sends the unsaved ones. */
const entry = (seq: number, kind: LogEntry['kind'], s: Step): LogEntry => ({ seq, kind, ...s });

/**
 * The document: one sentence's analysis (docs/tarkib-spec, §10). Every edit is a spec op applied
 * by core; its inverse is kept, so undo and redo replay ops (§13.1). Which reading is shown is
 * part of the view, not of the history.
 */
interface DocState {
  doc: AnalysisDoc | null;
  /** Server id of the sentence, or null for read-only previews (no autosave, no vocab). */
  sentenceId: string | null;
  vocab: VocabMarks;
  notes: DiagramNotes;
  /** The view: a named reading and explicit picks per choice node. */
  readingId: Id | null;
  select: Record<Id, Id>;
  past: Step[];
  future: Step[];
  /** The edit history log (spec §13.1): the last sequence number used, and entries not saved yet. */
  lastSeq: number;
  unsaved: LogEntry[];
  /** Autosave: these entries reached the server. */
  markSaved: (upToSeq: number) => void;
  /** Applies an op; returns false (and reports why) when integrity would break. */
  apply: (op: Op | null | undefined) => boolean;
  undo: () => void;
  redo: () => void;
  setReading: (readingId: Id | null) => void;
  pick: (choiceId: Id, alternativeId: Id) => void;
  setVocab: (vocab: VocabMarks) => void;
  setNotes: (notes: DiagramNotes) => void;
}

const LIMIT = 200;

export const useDoc = create<DocState>()((set, get) => ({
  doc: null,
  sentenceId: null,
  vocab: {},
  notes: {},
  readingId: null,
  select: {},
  past: [],
  future: [],
  lastSeq: 0,
  unsaved: [],
  markSaved: (upTo) => set((s) => ({ unsaved: s.unsaved.filter((e) => e.seq > upTo) })),
  apply: (op) => {
    const { doc, past, lastSeq, unsaved } = get();
    if (!doc || !op) return false;
    try {
      const r = applyOp(doc, op);
      const step = { op, inverse: r.inverse };
      set({
        doc: r.doc,
        past: [...past, step].slice(-LIMIT),
        future: [],
        lastSeq: lastSeq + 1,
        unsaved: [...unsaved, entry(lastSeq + 1, 'do', step)],
      });
      useUi.getState().setRefusal(null);
      return true;
    } catch (e) {
      if (e instanceof OpError) {
        useUi.getState().setRefusal(e.message);
        return false;
      }
      throw e;
    }
  },
  undo: () => {
    const { doc, past, future, lastSeq, unsaved } = get();
    const step = past.at(-1);
    if (!doc || !step) return;
    const r = applyOp(doc, step.inverse, { check: false });
    set({
      doc: r.doc,
      past: past.slice(0, -1),
      future: [step, ...future],
      lastSeq: lastSeq + 1,
      unsaved: [...unsaved, entry(lastSeq + 1, 'undo', step)],
    });
  },
  redo: () => {
    const { doc, past, future, lastSeq, unsaved } = get();
    const step = future[0];
    if (!doc || !step) return;
    const r = applyOp(doc, step.op);
    const again = { op: step.op, inverse: r.inverse };
    set({
      doc: r.doc,
      past: [...past, again],
      future: future.slice(1),
      lastSeq: lastSeq + 1,
      unsaved: [...unsaved, entry(lastSeq + 1, 'redo', again)],
    });
  },
  setReading: (readingId) => set({ readingId, select: {} }),
  pick: (choiceId, alternativeId) =>
    set((s) => ({ select: { ...s.select, [choiceId]: alternativeId } })),
  setVocab: (vocab) => set({ vocab }),
  setNotes: (notes) => set({ notes }),
}));

/** Load a sentence with its saved edit history (undo and redo survive a reload). */
export function loadDoc(
  sentenceId: string | null,
  doc: AnalysisDoc,
  vocab: VocabMarks = {},
  saved: { history?: History; lastSeq?: number } = {},
  notes: DiagramNotes = {},
) {
  const first = Object.values(doc.readings ?? {})[0];
  useDoc.setState({
    sentenceId,
    doc,
    vocab,
    notes,
    readingId: first?.id ?? null,
    select: {},
    past: saved.history?.past ?? [],
    future: saved.history?.future ?? [],
    lastSeq: saved.lastSeq ?? 0,
    unsaved: [],
  });
}

export const undo = () => useDoc.getState().undo();
export const redo = () => useDoc.getState().redo();
export function useHistory() {
  const canUndo = useDoc((s) => s.past.length > 0);
  const canRedo = useDoc((s) => s.future.length > 0);
  return { canUndo, canRedo };
}

/** The current view of the document (choices resolved by the reading and the picks). */
export function currentView(): View | null {
  const { doc, readingId, select } = useDoc.getState();
  return doc ? makeView(doc, { ...(readingId ? { readingId } : {}), select }) : null;
}

export function useView(): View | null {
  const doc = useDoc((s) => s.doc);
  const readingId = useDoc((s) => s.readingId);
  const select = useDoc((s) => s.select);
  return useMemo(
    () => (doc ? makeView(doc, { ...(readingId ? { readingId } : {}), select }) : null),
    [doc, readingId, select],
  );
}

/** Popovers outside the label flow (label and split popovers live in label/runtime.ts). */
export type Popover =
  | { kind: 'implicit'; id: Id }
  | { kind: 'group'; ids: Id[] }
  | { kind: 'relation'; from: Id; to: Id; query: string }
  | { kind: 'preset' }
  | {
      kind: 'groupLabel';
      id: Id;
      step: 'construction' | 'role';
      query: string;
      review?: { memberId: Id | null; query: string };
    };

/** The generated text's tab: the iʿrāb, the tarkīb narrative, or the «الصرف» section. */
export type GeneratedTab = 'irab' | 'tarkib' | 'sarf';

/** Autosave state, shown quietly in the card header. */
export type SaveState =
  | { state: 'idle' }
  | { state: 'saving' }
  | { state: 'saved' }
  | { state: 'error'; error: string };

/** The cursor flow's own state (A · Vim): modes, visual selection, jump hints, `.` memory. */
export interface VimSlice {
  /** Relate and fill are not here: they follow `pending` and `filling` (see vim.ts displayMode). */
  mode: 'normal' | 'visual' | 'hints';
  visual: Visual;
  /** Jump hints on screen (`f`): node key → letters; what has been typed; the mode to go back to. */
  hints: ReadonlyMap<string, string> | null;
  hintTyped: string;
  hintReturn: 'normal' | 'visual';
  /** Per group, the child the cursor last came down from (↑ / k goes back to it). */
  cameFrom: Record<string, string>;
  /** The last labelling edit, for `.`. */
  lastEdit: LastEdit | null;
  /** The `?` key sheet. */
  keySheet: boolean;
}

/** Editor UI state (not part of undo history). */
interface UiState extends VimSlice {
  /** A tool waiting for a click (one-shot: it springs back to Select after acting). */
  tool: Tool;
  /** The cursor: a part (leaf or implicit), a group, a hole (`hole:<edge>`) or a relation label
   * (`rel:<relation>`). It is also DOM focus in the diagram (roving tabindex). */
  selected: Id | null;
  /** Group tool: the nodes picked so far (any parts or groups, adjacent or not). */
  picked: Id[];
  /** Relate tool: the first node clicked. */
  pending: Id | null;
  /** A hole (empty slot edge) waiting for the next click to fill it (spec §13.2). */
  filling: Id | null;
  popover: Popover | null;
  notesOpen: boolean;
  inspectorOpen: boolean;
  inspectorSection: 'alternatives' | null;
  /** Relation types drawn on the diagram: all, or only those drawn this session (§15.3). */
  relations: 'all' | Set<string>;
  generated: GeneratedTab;
  /** Groups folded into one tile on the diagram (gap G8; view only, kept while on this sentence). */
  collapsed: ReadonlySet<Id>;
  save: SaveState;
  /** Why the last edit was refused (an integrity invariant), if it was. */
  refusal: string | null;
  setTool: (t: Tool) => void;
  /** A one-shot tool has acted: back to Select, keeping whatever it opened. */
  endTool: () => void;
  setVim: (patch: Partial<VimSlice>) => void;
  select: (id: Id | null) => void;
  togglePick: (id: Id) => void;
  clearPicked: () => void;
  setPending: (id: Id | null) => void;
  setFilling: (edgeId: Id | null) => void;
  openPopover: (p: Popover) => void;
  closePopover: () => void;
  toggleNotes: (open?: boolean) => void;
  toggleInspector: (open?: boolean, section?: 'alternatives') => void;
  showRelation: (type: string) => void;
  toggleAllRelations: () => void;
  setGenerated: (g: GeneratedTab) => void;
  toggleCollapsed: (id: Id) => void;
  setSave: (s: SaveState) => void;
  setRefusal: (r: string | null) => void;
  reset: () => void;
}

const initialVim: VimSlice = {
  mode: 'normal',
  visual: NO_VISUAL,
  hints: null,
  hintTyped: '',
  hintReturn: 'normal',
  cameFrom: {},
  lastEdit: null,
  keySheet: false,
};

const initialUi = {
  ...initialVim,
  tool: 'select' as Tool,
  selected: null,
  picked: [] as Id[],
  pending: null,
  filling: null as Id | null,
  popover: null as Popover | null,
  notesOpen: false,
  inspectorOpen: false,
  inspectorSection: null as UiState['inspectorSection'],
  relations: new Set<string>() as 'all' | Set<string>,
  generated: 'irab' as GeneratedTab,
  collapsed: new Set<Id>() as ReadonlySet<Id>,
  save: { state: 'idle' } as SaveState,
  refusal: null,
};

export const useUi = create<UiState>()((set) => ({
  ...initialUi,
  setTool: (tool) =>
    set({
      tool,
      pending: null,
      filling: null,
      popover: null,
      picked: [],
      mode: 'normal',
      visual: NO_VISUAL,
      hints: null,
    }),
  endTool: () => set({ tool: 'select' }),
  setVim: (patch) => set(patch),
  select: (selected) => set((s) => ({ selected, notesOpen: selected ? s.notesOpen : false })),
  togglePick: (id) =>
    set((s) => ({
      picked: s.picked.includes(id) ? s.picked.filter((x) => x !== id) : [...s.picked, id],
    })),
  clearPicked: () => set({ picked: [] }),
  setPending: (pending) => set({ pending }),
  setFilling: (filling) => set({ filling }),
  openPopover: (popover) => set({ popover }),
  closePopover: () => set({ popover: null }),
  toggleNotes: (open) => set((s) => ({ notesOpen: open ?? !s.notesOpen })),
  toggleInspector: (open, section) =>
    set((s) => ({ inspectorOpen: open ?? !s.inspectorOpen, inspectorSection: section ?? null })),
  showRelation: (type) =>
    set((s) => (s.relations === 'all' ? s : { relations: new Set([...s.relations, type]) })),
  toggleAllRelations: () => set((s) => ({ relations: s.relations === 'all' ? new Set() : 'all' })),
  setGenerated: (generated) => set({ generated }),
  toggleCollapsed: (id) =>
    set((s) => {
      const next = new Set(s.collapsed);
      if (!next.delete(id)) next.add(id);
      return { collapsed: next };
    }),
  setSave: (save) => set({ save }),
  setRefusal: (refusal) => set({ refusal }),
  reset: () =>
    set((s) => ({
      ...initialUi,
      relations: new Set(),
      collapsed: new Set(),
      // `.` remembers across sentences, like vim's.
      lastEdit: s.lastEdit,
    })),
}));
