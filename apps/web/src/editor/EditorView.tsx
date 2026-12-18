import {
  type AnalysisDoc,
  advisories,
  docStatus,
  G,
  type Id,
  isPartDone,
  moveOp,
  newId,
  nextUnlabelled,
  openAdvisories,
  partOf,
  progress,
  type Scene,
  splitWordOps,
  surfaceText,
  TARKIB,
  termLabel,
  type View,
  type WordType,
  writtenWords,
} from '@tarkeeb/core';
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import shell from '../app/Shell.module.css';
import { Diagram } from '../render/Diagram.tsx';
import { exportDiagramSvg } from '../render/exportSvg.ts';
import { exportText } from '../render/exportText.ts';
import { setBottomInset, useDiagramView } from '../render/follow.ts';
import { OverviewToggle } from '../render/OverviewToggle.tsx';
import { Button } from '../ui/Button.tsx';
import { usePhone, useRail, useTouch } from '../ui/breakpoints.ts';
import { Collapse } from '../ui/Collapse.tsx';
import { download } from '../ui/download.ts';
import { Kbd } from '../ui/Kbd.tsx';
import { useKeyboard } from '../ui/keyboard.ts';
import { DUR, TOAST_HOLD, useLinger, usePresence, useReducedMotion } from '../ui/motion.ts';
import { Sheet, SheetSlot } from '../ui/Sheet.tsx';
import { Toast } from '../ui/Toast.tsx';
import { ActionBar } from './ActionBar.tsx';
import { CornerControls } from './CornerControls.tsx';
import type { ExportKind } from './ExportMenu.tsx';
import { useGoTo } from './goTo.ts';
import { ImplicitPopover } from './ImplicitPopover.tsx';
import { canInspect, Inspector } from './Inspector.tsx';
import { KeySheet } from './KeySheet.tsx';
import { type CursorKind, type MenuUp, tapHint, whichKeys } from './keymap.ts';
import { GroupPopover } from './label/GroupPopover.tsx';
import { LabelPopover } from './label/LabelPopover.tsx';
import { ALL_LABELLED, SENTENCE_NEXT } from './label/labelFlow.ts';
import { PresetPopover } from './label/PresetPopover.tsx';
import { RelationPopover } from './label/RelationPopover.tsx';
import { usePrefetchRoleUsage } from './label/RoleStep.tsx';
import { announce, dispatch, useFlow } from './label/runtime.ts';
import { ModeChip, ModePill } from './ModePill.tsx';
import { bankOf, NotesCard } from './NotesCard.tsx';
import { isTopGroup, nodeNeedsWork } from './nav.ts';
import cardStyles from './SentenceCard.module.css';
import { SentenceCard } from './SentenceCard.tsx';
import { SplitPopover } from './SplitPopover.tsx';
import {
  endPass,
  focusPass,
  passOn,
  passUndo,
  setPassPhone,
  togglePass,
  usePass,
} from './sarf/passRuntime.ts';
import { SarfPassCard } from './sarf/SarfPassCard.tsx';
import { PASS_DONE, placeOf } from './sarf/sarfPass.ts';
import { currentView, redo, undo, useDoc, useHistory, useUi, useView } from './store.ts';
import { AppBar, type Tool, Toolbar } from './Toolbar.tsx';
import { displayMode } from './vim.ts';
import {
  activate,
  cancelMode,
  cursorFollowsFocus,
  dismissMenus,
  focusHome,
  holdToPick,
  makeGroup,
  menuOpen as menuIsOpen,
  menuOpenedFrom,
  onEditorKey,
  setNavGraph,
  toolbarTool,
  wantNext,
} from './vimRuntime.ts';

export interface EditorViewProps {
  /** Where the sentence is: the toolbar's two lines and the card's title ("Sentence 3"). */
  place: { label: string; line: string; title: string };
  /** The book's slug and the sentence's position in it; null in previews. */
  book: { slug: string; position: number } | null;
  prevHref: string | null;
  nextHref: string | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Does the cursor's key still name something in the document? */
function keyExists(doc: AnalysisDoc, key: string): boolean {
  if (key.startsWith('rel:')) return !!doc.relations[key.slice(4)];
  if (key.startsWith('hole:')) {
    const edge = key.slice(5);
    return Object.values(doc.nodes).some(
      (n) => n.kind === 'composition' && n.children.some((c) => c.id === edge && !c.childId),
    );
  }
  return !!doc.nodes[key];
}

/** What the inspector shows for the cursor: a hole's own group (the slot belongs to it). */
function inspectable(doc: AnalysisDoc, key: Id | null): Id | null {
  if (!key?.startsWith('hole:')) return key;
  const edge = key.slice(5);
  const group = Object.values(doc.nodes).find(
    (n) => n.kind === 'composition' && n.children.some((c) => c.id === edge),
  );
  return group?.id ?? null;
}

function cursorKind(view: View, key: Id | null): CursorKind {
  if (!key) return 'none';
  if (key.startsWith('hole:')) return 'hole';
  if (key.startsWith('rel:')) return 'arc';
  const n = view.doc.nodes[key];
  if (n?.kind === 'composition') {
    return isTopGroup(view, key) && nodeNeedsWork(view, key) ? 'sentence' : 'group';
  }
  if (n?.kind === 'implicit') return 'implicit';
  const p = partOf(view, key);
  return p && isPartDone(p) ? 'labelledPart' : 'part';
}

/**
 * Focus is never lost (labelling flow v2): whenever the editor's state changes and focus has
 * fallen to <body> (a popover closed or went inert, undo removed a node, the advance ended),
 * it goes back to the cursor, or to Next just after the sentence became complete.
 */
function useFocusKeeper() {
  useEffect(() => {
    let raf = 0;
    const check = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const a = document.activeElement;
        if (a && a !== document.body && a.isConnected && !a.closest('[inert]')) return;
        if (document.querySelector('dialog[open]')) return;
        focusHome();
      });
    };
    const subs = [useUi.subscribe(check), useFlow.subscribe(check), useDoc.subscribe(check)];
    return () => {
      cancelAnimationFrame(raf);
      for (const u of subs) u();
    };
  }, []);
}

/** The editor for one sentence: toolbar, sentence card, popovers, inspector and notes. */
export function EditorView(p: EditorViewProps) {
  const doc = useDoc((s) => s.doc);
  const view = useView();
  const apply = useDoc((s) => s.apply);
  const sentenceId = useDoc((s) => s.sentenceId);
  const vocab = useDoc((s) => s.vocab);
  const diagramNotes = useDoc((s) => s.notes);
  const readingId = useDoc((s) => s.readingId);
  const { canUndo, canRedo } = useHistory();
  const ui = useUi();
  const flowPopover = useFlow((s) => s.popover);
  const split = useFlow((s) => s.split);
  const announcement = useFlow((s) => s.announcement);
  // The ṣarf pass (docs/HANDOFF-sarf.md §2): its own walk, beside the labelling flow.
  const pass = usePass();
  const passRun = pass.phase === 'asking' || pass.phase === 'advancing';

  const selectedPart = view && ui.selected ? partOf(view, ui.selected) : undefined;
  const status = doc ? docStatus(doc) : 'not_started';

  // A cursor can vanish (erase, undo, re-split): drop it.
  useEffect(() => {
    if (doc && ui.selected && !keyExists(doc, ui.selected)) ui.select(null);
  }, [doc, ui]);

  // Keyboard: one handler, driven by the keymap table (keymap.ts, vimRuntime.ts).
  const go = useGoTo();
  const ctx = useRef({ goPrev: null as (() => void) | null, goNext: null as (() => void) | null });
  ctx.current = {
    goPrev: p.prevHref ? () => go(p.prevHref as string) : null,
    goNext: p.nextHref ? () => go(p.nextHref as string) : null,
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onEditorKey(e, ctx.current);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useFocusKeeper();

  // Completion: Next becomes the filled button, focus moves to it and it is announced (§3d).
  const lastStatus = useRef<{ docId: string; status: string } | null>(null);
  useEffect(() => {
    if (!doc) return;
    const prev = lastStatus.current;
    lastStatus.current = { docId: doc.id, status };
    if (prev?.docId === doc.id && prev.status !== 'complete' && status === 'complete') {
      announce('Sentence complete.');
      wantNext();
      requestAnimationFrame(() => {
        if (!document.querySelector('[role="dialog"][data-state="enter"]')) focusHome();
      });
    }
  }, [doc, status]);

  const onNav = useCallback(setNavGraph, []);
  useEffect(() => () => setNavGraph(null), []);

  usePrefetchRoleUsage();
  // Phones (docs/HANDOFF-mobile.md §3a): the app bar and ⋯ instead of the toolbar, the action bar,
  // and the mode chip instead of the pill. Every menu is a sheet over the action bar (§2a.7,
  // §5 row 49); it stays up through the advance while another menu is coming (timeline M1).
  const phone = usePhone();
  const rail = useRail();
  const touch = useTouch();
  const keyboard = useKeyboard();
  // The notes and inspector cards grow open under the sentence card (§5d); on a phone they are
  // full-height sheets (mobile §2b.1), which leave as a sheet does.
  const reduced = useReducedMotion();
  const cardExit = reduced ? 0 : phone ? DUR.brisk : DUR.fast + DUR.normal;
  const bank = selectedPart ? bankOf(selectedPart) : undefined;
  const notesOpen = ui.notesOpen && !!selectedPart && !!bank;
  const notes = usePresence(notesOpen, cardExit);
  const notesPart = useRef(selectedPart);
  if (notesOpen) notesPart.current = selectedPart;
  const inspectId = doc ? inspectable(doc, ui.selected) : null;
  const inspectorOpen = ui.inspectorOpen && canInspect(view, inspectId);
  const inspector = usePresence(inspectorOpen, cardExit);
  const inspected = useRef(inspectId);
  if (inspectorOpen) inspected.current = inspectId;
  // ⋯'s messages ("Copied the text."), as a toast on a phone (mobile §3a, row 53).
  const [message, setMessage] = useState<{ text: string; n: number } | null>(null);
  const toast = useLinger(message, reduced ? 0 : DUR.fast);
  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(() => setMessage(null), TOAST_HOLD);
    return () => window.clearTimeout(t);
  }, [message]);
  const advancing = useFlow((s) => s.advancing);
  const groupNext = useFlow((s) => s.groupNext);
  const menuOpen = flowPopover?.phase === 'enter' || !!split || !!ui.popover;
  const partNext = phone && advancing && view ? nextUnlabelled(view, advancing) : null;
  // The pass renders into the same sheet, which stays up through its advance (timeline S-B).
  const sheetUp = phone && (menuOpen || !!partNext || !!groupNext || passRun);
  useEffect(() => setPassPhone(phone), [phone]);
  // One thing at a time: a label menu opening (the type switch, a role chip) ends the pass.
  useEffect(() => {
    if (menuOpen && passRun) endPass();
  }, [menuOpen, passRun]);
  const sheet = usePresence(sheetUp, reduced ? 0 : DUR.brisk);
  // The height the sheet covers: the diagram keeps the cursor 12 px above it (§4h) and the page
  // can scroll clear of it.
  const [sheetCover, setSheetCover] = useState(0);
  const onSheetCover = useCallback((px: number) => {
    setSheetCover(px);
    setBottomInset(px);
  }, []);
  useEffect(() => () => setBottomInset(0), []);
  // Every popover plays its exit with its last props (§5d rows 1, 20, 21, 33–35); in a phone's
  // sheet, for as long as the sheet takes to slide away.
  const exitMs = reduced ? 0 : phone ? DUR.brisk : DUR.fast;
  const splitShown = useLinger(split, exitMs);
  const implicitShown = useLinger(ui.popover?.kind === 'implicit' ? ui.popover.id : null, exitMs);
  const groupShown = useLinger(
    ui.popover?.kind === 'groupLabel' ? ui.popover : null,
    exitMs,
    !!groupNext && phone,
  );
  const relationShown = useLinger(ui.popover?.kind === 'relation' ? ui.popover : null, exitMs);
  const presetShown = useLinger(
    ui.popover?.kind === 'preset' ? { picks: ui.picked } : null,
    exitMs,
  );
  const keySheet = usePresence(ui.keySheet, reduced ? 0 : DUR.normal);

  const mode = displayMode({ ...ui, form: passRun });
  const picking = mode === 'visual' || (mode === 'normal' && ui.tool === 'group');
  const overview = useDiagramView((s) => s.overview);
  // The overview shows the sentence's shape, not one word's menu: a sheet up goes down for it.
  useEffect(() => {
    if (overview && phone && (menuIsOpen() || passOn())) dismissMenus();
  }, [overview, phone]);
  const chip = useLinger(
    phone && !sheetUp && (mode !== 'normal' || picking)
      ? {
          mode,
          picking,
          count: ui.picked.length,
          source:
            ui.pending && doc?.nodes[ui.pending] && view
              ? surfaceText(view, view.resolve(ui.pending))
              : null,
          slot: ui.filling ? fillingRoleOf(doc, ui.filling) : null,
        }
      : null,
    exitMs,
  );
  const notesOnFit = useMemo(
    () => (phone && doc && view ? openAdvisories(advisories(doc, view)).length : 0),
    [phone, doc, view],
  );
  // The page is inert while a modal plays its exit: focus goes back once it is gone.
  const sheetWasOpen = useRef(false);
  useEffect(() => {
    if (keySheet.mounted) sheetWasOpen.current = true;
    else if (sheetWasOpen.current) {
      sheetWasOpen.current = false;
      focusHome();
    }
  }, [keySheet.mounted]);

  if (!doc || !view) return null;

  const onType = (t: WordType) => dispatch({ type: 'TOOLBAR_TYPE', wordType: t });
  const doUndo = () => {
    passUndo();
    undo();
    dispatch({ type: 'UNDO' });
  };
  const doRedo = () => {
    passUndo();
    redo();
    dispatch({ type: 'UNDO' });
  };

  const words = writtenWords(doc);
  const overlay = (S: Scene, reportBottom: (px: number) => void): ReactNode => {
    const shown = splitShown.value;
    // On a phone the split is a sheet (below), not a popover in the diagram.
    if (!shown || phone) return null;
    const word = words.find((w) => w.wordIndex === shown.wordIndex);
    const boxes = S.tiles.filter((t) => t.kind === 'leaf' && t.wordIndex === shown.wordIndex);
    if (!word || boxes.length === 0) return null;
    const centre =
      (Math.min(...boxes.map((b) => b.x)) + Math.max(...boxes.map((b) => b.x + b.width))) / 2;
    const geo = G.splitPopover;
    const left = clamp(centre - geo.caret, 0, S.width - geo.width);
    const top = S.top + S.geo.tileY + S.geo.tileHeight + G.popoverGap;
    return (
      <SplitPopover
        key={word.wordIndex}
        word={{ text: word.text, segments: word.segments.map((s) => ({ text: s.quote.exact })) }}
        top={top}
        left={left}
        caretX={centre - left}
        onSplit={onSplitParts(word.wordIndex)}
        onClose={() => dispatch({ type: 'SPLIT_CLOSE' })}
        onBottom={reportBottom}
        state={splitShown.state}
      />
    );
  };

  const onSplitParts = (wordIndex: number) => (parts: string[]) => {
    const v = currentView();
    if (v) apply(splitWordOps(v, wordIndex, parts, newId));
    dispatch({ type: 'SPLIT_MADE' });
  };
  // A phone's split sheet (§4d): Make part goes straight on to the type step (SPLIT_CLOSE after
  // the cut opens the word's first part).
  const splitWordOf = (wordIndex: number) => {
    const word = words.find((w) => w.wordIndex === wordIndex);
    if (!word) return null;
    return (
      <SplitPopover
        key={word.wordIndex}
        sheet
        word={{ text: word.text, segments: word.segments.map((s) => ({ text: s.quote.exact })) }}
        onSplit={onSplitParts(word.wordIndex)}
        onClose={() => dispatch({ type: 'SPLIT_CLOSE' })}
        state={splitShown.state}
      />
    );
  };

  const splittingWord = split ? words.find((w) => w.wordIndex === split.wordIndex) : undefined;
  const nameOf = (id: Id | null) =>
    id && doc.nodes[id] ? surfaceText(view, view.resolve(id)) : null;
  const pickedNames = ui.picked
    .filter((id) => doc.nodes[id])
    .map((id) => ({ id, name: surfaceText(view, view.resolve(id)) }));
  const fillingRole = ui.filling ? fillingRoleOf(doc, ui.filling) : null;
  const { parts, labelled } = progress(doc);
  const menuUp: MenuUp =
    flowPopover?.phase === 'enter'
      ? flowPopover.step
      : split
        ? 'split'
        : ui.popover?.kind === 'groupLabel'
          ? ui.popover.step === 'construction'
            ? 'construction'
            : 'groupRole'
          : ui.popover?.kind === 'relation' ||
              ui.popover?.kind === 'preset' ||
              ui.popover?.kind === 'implicit'
            ? ui.popover.kind
            : null;
  const typeOf = flowPopover?.phase === 'enter' ? partOf(view, flowPopover.partId) : undefined;
  const hint = (
    <HintLine
      touch={
        touch
          ? tapHint({
              menu: menuUp,
              canSplit:
                typeOf?.node.kind === 'leaf' &&
                [...new Intl.Segmenter('ar', { granularity: 'grapheme' }).segment(typeOf.text)]
                  .length >= 2,
              mode,
              picking,
              picks: ui.picked.length,
              tool: ui.tool,
              overview,
              complete: status === 'complete',
              nothingLabelled: status === 'not_started',
              allLabelled: parts > 0 && labelled === parts && status !== 'complete',
              cursor: cursorKind(view, ui.selected),
              pass: passRun ? 'on' : pass.done ? 'done' : null,
            })
          : null
      }
      passDone={pass.done && !passRun}
      menuUp={menuUp !== null}
      mode={mode}
      cursor={cursorKind(view, ui.selected)}
      tool={ui.tool}
      picked={pickedNames}
      pending={nameOf(ui.pending)}
      fillingRole={fillingRole}
      refusal={ui.refusal}
      allLabelled={parts > 0 && labelled === parts && status !== 'complete'}
    />
  );
  const groupOpen = ui.popover?.kind === 'groupLabel' ? ui.popover.id : null;
  const onExport = async (kind: ExportKind) => {
    const name = `sentence-${p.book?.position ?? 1}`;
    if (kind === 'json')
      download(`${name}.json`, `${JSON.stringify(doc, null, 2)}\n`, 'application/json');
    else if (kind === 'svg')
      download(
        `${name}.svg`,
        await exportDiagramSvg(doc, view, {
          relations: ui.relations,
          collapsed: ui.collapsed,
        }),
        'image/svg+xml',
      );
    else if (kind === 'text')
      download(`${name}.txt`, exportText(doc, view, diagramNotes), 'text/plain;charset=utf-8');
    else await navigator.clipboard.writeText(exportText(doc, view, diagramNotes));
  };

  // The action bar's verbs are the toolbar's; tapping a tool that is still waiting for its tap
  // (nothing picked) puts it down again, since a phone has no Esc.
  const onAction = (t: Tool) => {
    const s = useUi.getState();
    toolbarTool(s.tool === t && s.picked.length === 0 && !s.pending ? 'select' : t);
  };
  const readings = Object.values(doc.readings ?? {}).map((r) => ({ id: r.id, label: r.label }));

  return (
    <>
      {phone ? (
        <AppBar
          place={p.place}
          book={p.book}
          prevHref={p.prevHref}
          nextHref={p.nextHref}
          complete={status === 'complete'}
          more={{
            notes: {
              open: notesOpen,
              enabled: !!selectedPart && !!bank,
              why: selectedPart ? 'Give the part a type first' : 'Tap a word first',
              onToggle: () => ui.toggleNotes(),
            },
            inspector: {
              open: inspectorOpen,
              enabled: canInspect(view, inspectId),
              advisories: notesOnFit,
              onToggle: () => ui.toggleInspector(),
            },
            relations: {
              count: Object.keys(doc.relations).length,
              shown: ui.relations === 'all',
              onToggle: ui.toggleAllRelations,
            },
            readings: { list: readings, current: readingId },
            onReading: (id) => useDoc.getState().setReading(id),
            onExport,
            onMessage: (text) => setMessage((m) => ({ text, n: (m?.n ?? 0) + 1 })),
            onForms: togglePass,
          }}
        />
      ) : (
        <Toolbar
          tool={ui.tool}
          relating={!!ui.pending}
          onTool={toolbarTool}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={doUndo}
          onRedo={doRedo}
          place={p.place}
          book={p.book}
          prevHref={p.prevHref}
          nextHref={p.nextHref}
          complete={status === 'complete'}
          selectedType={selectedPart ? (selectedPart.type ?? undefined) : null}
          onType={onType}
          roleOpen={flowPopover?.phase === 'enter' && flowPopover.step === 'role'}
          onRole={() => {
            // Don't reopen a stale word if the cursor moved before the toolbar re-rendered.
            const id = useUi.getState().selected;
            if (id !== selectedPart?.id) return;
            const closing = flowPopover?.phase === 'enter' && flowPopover.step === 'role';
            // Opened from the toolbar: Esc (or a pick) gives focus back to Role ▾.
            if (!closing) menuOpenedFrom(document.activeElement);
            dispatch(closing ? { type: 'CLOSE' } : { type: 'OPEN_ROLE', id });
          }}
          notesOpen={notesOpen}
          notesEnabled={!!selectedPart && !!bank}
          onNotes={() => ui.toggleNotes()}
          inspectorOpen={inspectorOpen}
          inspectorEnabled={canInspect(view, inspectId)}
          onInspector={() => ui.toggleInspector()}
          formsOn={passRun}
          onForms={togglePass}
        />
      )}
      <main
        className={`${shell.workspace} ${shell.editor} m-fade`}
        data-chip={chip.value ? '' : undefined}
        data-sheet-up={sheet.mounted ? (rail ? 'side' : 'bottom') : undefined}
        style={{ '--sheet-cover': `${sheetCover}px` } as CSSProperties}
      >
        <SentenceCard
          key={p.book?.position ?? 0}
          view={view}
          title={p.place.title}
          splitting={splittingWord?.text}
          save={sentenceId ? ui.save : undefined}
          readingId={readingId}
          onReading={(id) => useDoc.getState().setReading(id)}
          relationsShown={ui.relations === 'all'}
          onRelations={ui.toggleAllRelations}
          generated={ui.generated}
          onGenerated={ui.setGenerated}
          mode={
            <ModePill
              className={cardStyles.wideOnly}
              mode={mode}
              count={ui.picked.length}
              source={nameOf(ui.pending)}
              slot={fillingRole}
              form={placeOf(pass.list, pass.partId)}
            />
          }
          onExport={onExport}
          hint={hint}
          overview={phone ? <OverviewToggle /> : undefined}
        >
          <Diagram
            doc={doc}
            view={view}
            relations={ui.relations}
            collapsed={ui.collapsed}
            onCollapse={ui.toggleCollapsed}
            notes={diagramNotes}
            onMove={
              ui.tool === 'select'
                ? (nodeId, groupId, index) => {
                    const v = currentView();
                    if (v) apply(moveOp(v, nodeId, groupId, index));
                  }
                : undefined
            }
            onHold={touch ? holdToPick : undefined}
            selected={ui.selected}
            picked={ui.picked}
            pending={ui.pending}
            inBank={new Set(Object.keys(vocab))}
            onNode={activate}
            onNavFocus={cursorFollowsFocus}
            onNav={onNav}
            hints={ui.hints}
            hintTyped={ui.hintTyped}
            onRoleChip={(id) => {
              ui.closePopover();
              dispatch({ type: 'CLICK_ROLE_CHIP', id });
            }}
            onGroupRole={(id) => {
              ui.select(id);
              ui.openPopover({ kind: 'groupLabel', id, step: 'role', query: '' });
            }}
            filling={ui.filling}
            onChoice={(choiceId) => {
              const target = view.resolve(choiceId);
              ui.select(target.id);
              ui.toggleInspector(true);
            }}
            openPart={
              flowPopover?.phase === 'enter' ? flowPopover.partId : passRun ? pass.partId : null
            }
            openGroup={groupOpen}
            onBackground={() => {
              // The pass keeps its word; focus goes back into its card.
              if (passRun) {
                focusPass();
                return;
              }
              ui.setPending(null);
              ui.closePopover();
              useUi.setState({ mode: 'normal', picked: [], hints: null });
              dispatch({ type: 'DESELECT' });
            }}
            overlay={overlay}
          />
        </SentenceCard>
        {!phone && inspector.mounted && inspected.current && (
          <Collapse state={inspector.state} panel="inspector">
            <Inspector view={view} id={inspected.current} />
          </Collapse>
        )}
        {!phone && notes.mounted && notesPart.current && bankOf(notesPart.current) && (
          <Collapse state={notes.state} panel="notes">
            <NotesCard
              key={notesPart.current.id}
              part={notesPart.current}
              bank={bankOf(notesPart.current) as NonNullable<ReturnType<typeof bankOf>>}
            />
          </Collapse>
        )}
      </main>
      {/* On a phone: full-height modal sheets instead of cards (mobile §2b.1). */}
      {phone && inspector.mounted && inspected.current && (
        <Inspector
          view={view}
          id={inspected.current}
          sheet={{ state: inspector.state, side: rail }}
        />
      )}
      {phone && notes.mounted && notesPart.current && bankOf(notesPart.current) && (
        <NotesCard
          key={notesPart.current.id}
          part={notesPart.current}
          bank={bankOf(notesPart.current) as NonNullable<ReturnType<typeof bankOf>>}
          sheet={{ state: notes.state, side: rail }}
        />
      )}
      {sheet.mounted && (
        <Sheet state={sheet.state} side={rail} onDismiss={dismissMenus} onCover={onSheetCover}>
          <SheetSlot state={sheet.state} />
        </Sheet>
      )}
      {phone && splitShown.value && splitWordOf(splitShown.value.wordIndex)}
      <LabelPopover view={view} />
      <SarfPassCard view={view} />
      {groupShown.value && doc.nodes[groupShown.value.id] && (
        <GroupPopover
          key={groupShown.value.id}
          view={view}
          id={groupShown.value.id}
          step={groupShown.value.step}
          query={groupShown.value.query}
          state={groupShown.state}
        />
      )}
      {relationShown.value && (
        <RelationPopover
          view={view}
          from={relationShown.value.from}
          to={relationShown.value.to}
          state={relationShown.state}
        />
      )}
      {presetShown.value && (
        <PresetPopover view={view} picks={presetShown.value.picks} state={presetShown.state} />
      )}
      {implicitShown.value && doc.nodes[implicitShown.value] && (
        <ImplicitPopover
          key={implicitShown.value}
          view={view}
          id={implicitShown.value}
          state={implicitShown.state}
        />
      )}
      {keySheet.mounted && (
        <KeySheet state={keySheet.state} onClose={() => ui.setVim({ keySheet: false })} />
      )}
      <div aria-live="polite" className="visually-hidden">
        <span key={announcement.n}>{announcement.text}</span>
      </div>
      <CornerControls />
      {/* A landmark for the phone's bottom tools (the app bar is the banner); it holds no box of
          its own, so the bar and the chip stay fixed to the screen. */}
      <section aria-label="Tools" className={shell.contents}>
        {phone && (
          <ActionBar
            tool={ui.tool}
            relating={!!ui.pending}
            picking={picking}
            onTool={onAction}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={doUndo}
            onRedo={doRedo}
            // Under a sheet, and while the phone's keyboard is up (mobile §4j, row 49).
            hidden={sheetUp || keyboard > 0}
            rail={rail}
          />
        )}
        {chip.value && (
          <ModeChip
            {...chip.value}
            state={chip.state}
            onCancel={cancelMode}
            onPreset={() => useUi.getState().openPopover({ kind: 'preset' })}
            onGroup={() => makeGroup()}
          />
        )}
      </section>
      {toast.value && (
        <Toast key={toast.value.n} place={chip.value ? 'chip' : 'bar'} state={toast.state}>
          {toast.value.text}
        </Toast>
      )}
    </>
  );
}

/** The role a hole waits for (FILL مجرور): its edge's role, or ؟ when it has none yet. */
function fillingRoleOf(doc: AnalysisDoc | null, edge: Id): string | null {
  for (const n of Object.values(doc?.nodes ?? {})) {
    if (n.kind !== 'composition') continue;
    const e = n.children.find((x) => x.id === edge);
    if (e) return e.role ? termLabel(e.role, TARKIB) : '؟';
  }
  return null;
}

/**
 * The hint line under the card, which-key style: the keys that apply right now, from the keymap
 * table. Waiting states (a hole to fill, a relate source, picks to group) say what comes next.
 */
function HintLine({
  touch,
  menuUp,
  mode,
  cursor,
  tool,
  picked,
  pending,
  fillingRole,
  refusal,
  allLabelled,
  passDone,
}: {
  /** On touch (any width, mobile §4i): the line in taps, from `tapHint`; null with a keyboard. */
  touch: string | null;
  /** A menu is up (its hint comes first). */
  menuUp: boolean;
  mode: ReturnType<typeof displayMode>;
  cursor: CursorKind;
  tool: string;
  picked: { id: Id; name: string }[];
  pending: string | null;
  fillingRole: string | null;
  refusal: string | null;
  allLabelled: boolean;
  /** The ṣarf pass has been through every word (docs/HANDOFF-sarf.md §2e). */
  passDone: boolean;
}) {
  const ar = (t: string) => (
    <span lang="ar" className={cardStyles.hintAr}>
      {t}
    </span>
  );
  const keys = (
    <>
      {whichKeys(mode, cursor).map((k) => (
        <span key={k.label}>
          {k.keys.map((x) => (
            <Kbd key={x}>{x}</Kbd>
          ))}
          {k.label}
        </span>
      ))}
    </>
  );
  if (refusal) {
    return (
      <span role="alert">
        That edit would break the analysis's data ({refusal.replace(/^[a-z.]+: /, '')}), so it was
        not made.
      </span>
    );
  }
  if (touch !== null) {
    if (!menuUp && fillingRole) {
      return <span>Tap the part or group that fills {ar(fillingRole)}.</span>;
    }
    if (!menuUp && pending) return <span>Relate {ar(pending)} to… tap the target.</span>;
    return (
      <>
        <span>{touch}</span>
        {/* With a wide screen (an iPad) there is no picking chip: its buttons stay here. */}
        {!menuUp && picked.length > 0 && (
          <>
            <Button variant="primary" className={cardStyles.wideOnly} onClick={() => makeGroup()}>
              Group them
            </Button>
            <Button
              variant="secondary"
              className={cardStyles.wideOnly}
              onClick={() => useUi.getState().openPopover({ kind: 'preset' })}
            >
              Preset…
            </Button>
          </>
        )}
      </>
    );
  }
  if (mode === 'form') {
    return (
      <>
        <span>Pick its form:</span>
        {keys}
      </>
    );
  }
  if (fillingRole) {
    return (
      <>
        <span>Move to the part or group that fills {ar(fillingRole)}, or click it.</span>
        {keys}
      </>
    );
  }
  if (pending) {
    return (
      <>
        <span>Relate {ar(pending)} to… move to the target (or click it).</span>
        {keys}
      </>
    );
  }
  if (picked.length) {
    return (
      <>
        <span>
          Selected{' '}
          {picked.map((n, i) => (
            <span key={n.id}>
              {i > 0 && ' · '}
              {ar(n.name)}
            </span>
          ))}
        </span>
        <Button variant="primary" className={cardStyles.wideOnly} onClick={() => makeGroup()}>
          Group them
        </Button>
        <Button
          variant="secondary"
          className={cardStyles.wideOnly}
          onClick={() => useUi.getState().openPopover({ kind: 'preset' })}
        >
          Preset…
        </Button>
        {keys}
      </>
    );
  }
  switch (tool) {
    case 'split':
      return <span>Split: click a word to cut it into parts. Esc cancels.</span>;
    case 'group':
      return (
        <span>
          Group: click the parts or groups that belong together, in any order (gaps are fine). Or
          from the keys: <Kbd>v</Kbd> select, then <Kbd>g</Kbd>.
        </span>
      );
    case 'relate':
      return <span>Relate: click a part or group, then the one it relates to. Esc cancels.</span>;
    case 'implicit':
      return <span>Click a word to add an implied word after it. Esc cancels.</span>;
    case 'erase':
      return (
        <span>
          Erase: click a part (clears its labels), an implied word, a group's label (ungroups it), a
          slot or a relation. Undo brings it back.
        </span>
      );
  }
  const sentence = mode === 'normal' && cursor === 'sentence';
  if (passDone && mode === 'normal') {
    return (
      <>
        <span>
          {PASS_DONE} <Kbd>t</Kbd> starts again.
        </span>
        {keys}
      </>
    );
  }
  return (
    <>
      {sentence && <span>{SENTENCE_NEXT}</span>}
      {allLabelled && mode === 'normal' && !sentence && <span>{ALL_LABELLED}</span>}
      {keys}
    </>
  );
}
