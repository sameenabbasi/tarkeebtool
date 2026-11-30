import {
  arrow,
  autoUpdate,
  FloatingPortal,
  flip,
  offset,
  shift,
  size,
  useFloating,
} from '@floating-ui/react';
import {
  type AttrMap,
  classOf,
  G,
  type Id,
  partOf,
  searchTerms,
  type View,
  type WordClass,
} from '@tarkeeb/core';
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { AppearProvider, useAppear } from '../../render/appear.tsx';
import { Button } from '../../ui/Button.tsx';
import { usePhone } from '../../ui/breakpoints.ts';
import { isField, keepTabInside } from '../../ui/focus.ts';
import { Icon } from '../../ui/Icon.tsx';
import { Kbd } from '../../ui/Kbd.tsx';
import { DUR, staggerIndex, useExitList, usePresence, useReducedMotion } from '../../ui/motion.ts';
import { SearchMenu } from '../../ui/SearchMenu.tsx';
import { SheetContent } from '../../ui/Sheet.tsx';
import { ariaKeys, matchKey } from '../keymap.ts';
import pop from '../label/LabelPopover.module.css';
import {
  type Chip,
  type ChipGroup,
  type ChipRow,
  type RowModel,
  rowModels,
  visibleChips,
} from './passModel.ts';
import { dispatchPass, flushPass, usePass } from './passRuntime.ts';
import styles from './SarfPassCard.module.css';
import { partialNote, SighaGrid } from './SighaGrid.tsx';
import { placeOf, type SarfPassState } from './sarfPass.ts';

/**
 * The ṣarf pass on screen (docs/HANDOFF-sarf.md §2b, §2d, §2f): on a desktop or an iPad a card
 * anchored under the word, in the label popover's look (caret, flip and shift, the glide to the
 * next word); on a phone the same content in the editor's shared label sheet (`SheetContent`;
 * EditorView keeps the sheet up while the pass runs). Header: "Word forms · 3 of 7" over the word,
 * ‹ previous word, Close. Rows of the course's pairs, the ṣīgha grid for a verb's word form.
 * Footer: Skip, Next ›. Every pick commits at once, one undo step each. The state is the reducer's
 * (`sarfPass.ts`); this file draws it and turns keys into its events.
 */

const columnOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-part-column="${CSS.escape(id)}"]`);

const isAsking = (s: SarfPassState) => s.phase === 'asking';

/** The focused row brought into its scroller's view, at once (S5): never the page around it. */
function reveal(row: Element) {
  let box = row.parentElement;
  while (box && box.scrollHeight <= box.clientHeight) box = box.parentElement;
  if (!box || box === document.scrollingElement || box === document.body) return;
  const r = row.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  if (r.top < b.top) box.scrollTop -= b.top - r.top;
  else if (r.bottom > b.bottom) box.scrollTop += Math.min(r.bottom - b.bottom, r.top - b.top);
}

/** The chips of a row element, as the arrows walk them (More… last). */
const chipsIn = (row: Element | null | undefined) =>
  row ? [...row.querySelectorAll<HTMLElement>('[data-chip]')] : [];

/** Chooses the nth chip of a row (1–9), as the row shows them (Other kinds… has its own digits). */
function pickNth(row: RowModel | undefined, n: number, moreOpen: boolean) {
  if (row?.kind !== 'chips') return;
  const chip = visibleChips(row, moreOpen && row.more?.kind === 'more')[n - 1];
  if (chip) dispatchPass({ type: 'PICK', row: row.key, value: chip.value });
}

const digitOf = (e: KeyboardEvent) => {
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
  return m ? Number(m[1]) : undefined;
};

export function SarfPassCard({ view }: { view: View }) {
  const pass = usePass();
  const phone = usePhone();
  const reduced = useReducedMotion();
  const on = pass.phase === 'asking' || pass.phase === 'advancing';
  // S1: the card pops out (100); on a phone the sheet slides away with its content (150).
  const presence = usePresence(on, reduced ? 0 : phone ? DUR.brisk : DUR.fast);
  // The last word shown stays through the exit.
  const last = useRef<Id | null>(null);
  if (pass.partId && view.doc.nodes[pass.partId]) last.current = pass.partId;
  if (!presence.mounted || !last.current) return null;
  return (
    <PassCard
      view={view}
      pass={pass}
      id={last.current}
      state={presence.state}
      phone={phone}
      reduced={reduced}
    />
  );
}

function PassCard({
  view,
  pass,
  id,
  state,
  phone,
  reduced,
}: {
  view: View;
  pass: SarfPassState;
  id: Id;
  state: 'enter' | 'exit';
  phone: boolean;
  reduced: boolean;
}) {
  const part = partOf(view, id);
  const rows = rowModels(view, id);
  const { n, m } = placeOf(pass.list, id);
  const kicker = `Word forms · ${n} of ${m}`;
  const label = `Word forms of ${part?.text ?? ''}`;
  const asking = isAsking(pass) && state === 'enter';
  // Which rows show More… / Other kinds… open: the word's own (a new word starts closed).
  const [open, setOpen] = useState<{ id: Id; rows: Record<string, boolean> }>({ id, rows: {} });
  const moreOpen = open.id === id ? open.rows : {};
  const toggleMore = (key: string, to?: boolean) =>
    setOpen({ id, rows: { ...moreOpen, [key]: to ?? !moreOpen[key] } });

  // ---- focus: into the focused row when the card arrives on a word, and when the row changes
  // while focus is in the card (a pick moves it on, S5); never out of the Inspector beside it.
  const root = useRef<HTMLDivElement | null>(null);
  const seen = useRef<{ id: Id | null; phase: string; row: string | null }>({
    id: null,
    phase: 'off',
    row: null,
  });
  const settle = useCallback(() => {
    const box = root.current;
    const s = usePass.getState();
    const before = seen.current;
    if (!box) return;
    const a = document.activeElement;
    if (s.phase === 'advancing') {
      // The rows fade out and go inert: focus waits on the card, so a key typed ahead reaches it.
      if (a && box.contains(a) && a !== box && !phone) box.focus({ preventScroll: true });
      seen.current = { id: s.partId, phase: s.phase, row: s.row };
      return;
    }
    if (s.phase !== 'asking' || !s.row) return;
    seen.current = { id: s.partId, phase: s.phase, row: s.row };
    const lost = !a || a === document.body || !a.isConnected || !!a.closest('[inert]');
    const arrived = before.id !== s.partId || before.phase !== 'asking';
    if (!arrived && (before.row === s.row || !(lost || box.contains(a)))) return;
    const rowEl = box.querySelector(`[data-pass-row="${CSS.escape(s.row)}"]`);
    if (rowEl && a && rowEl.contains(a)) return;
    const stop =
      rowEl?.querySelector<HTMLElement>('[tabindex="0"]') ??
      box.querySelector<HTMLElement>('[data-pass-focus]');
    (stop ?? box).focus({ preventScroll: true });
    if (rowEl) reveal(rowEl);
  }, [phone]);
  useLayoutEffect(settle);
  const setRoot = useCallback(
    (el: HTMLDivElement | null) => {
      root.current = el;
      if (el) settle();
    },
    [settle],
  );

  // ---- keys (keymap.ts, section "Word forms"; mode `form`)
  const onKeys = (e: KeyboardEvent<HTMLElement>) => {
    if (e.defaultPrevented || e.altKey) return;
    const t = e.target as HTMLElement;
    // In the Other kinds… search, only Esc is ours: it puts the search away.
    if (isField(t)) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        const row = t.closest('[data-pass-row]')?.getAttribute('data-pass-row');
        if (row) toggleMore(row, false);
        requestAnimationFrame(() =>
          root.current?.querySelector<HTMLElement>(`[data-more="${row}"]`)?.focus(),
        );
      }
      return;
    }
    const def = matchKey(e, 'form');
    if (!def || def.id === 'undo' || def.id === 'redo' || def.id === 'sarf') return;
    const s = usePass.getState();
    const take = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (s.phase === 'advancing') {
      take();
      // Esc only stops the advance (label flow rule 16b); a key for the next word brings it now
      // and acts there (rule 16c): a digit picks, Space skips, anything else only arrives.
      if (def.id === 'escape') {
        dispatchPass({ type: 'CANCEL_ADVANCE' });
        return;
      }
      flushPass();
      const now = usePass.getState();
      if (def.id === 'formPick' && now.partId) {
        const d = digitOf(e);
        const row = rowModels(view, now.partId).find((r) => r.key === now.row);
        if (d) pickNth(row, d, false);
      } else if (def.id === 'formSkip') dispatchPass({ type: 'SKIP_WORD' });
      return;
    }
    if (s.phase !== 'asking') return;
    const rowEl = t.closest('[data-pass-row]');
    const rowKey = rowEl?.getAttribute('data-pass-row') ?? s.row;
    const chip = t.closest<HTMLElement>('[data-chip]');
    const isButton = !!t.closest('button');
    switch (def.id) {
      case 'escape':
        take();
        dispatchPass({ type: 'END' });
        return;
      case 'formPick': {
        take();
        const d = digitOf(e);
        const row = rows.find((r) => r.key === rowKey);
        if (d && rowKey) pickNth(row, d, !!moreOpen[rowKey]);
        return;
      }
      case 'formLeft':
      case 'formRight': {
        // Right to left: ← is the next choice in reading order.
        const all = chipsIn(rowEl);
        const i = chip ? all.indexOf(chip) : -1;
        if (i < 0) return;
        take();
        const k = def.id === 'formLeft' ? 1 : -1;
        all[(i + k + all.length) % all.length]?.focus();
        return;
      }
      case 'formNextRow':
      case 'formPrevRow':
        take();
        dispatchPass({ type: def.id === 'formNextRow' ? 'NEXT_ROW' : 'PREV_ROW' });
        return;
      case 'formEnter': {
        const value = chip?.dataset.value;
        if (value === undefined || !rowKey) return; // another button: its own Enter
        take();
        if (chip?.getAttribute('aria-pressed') === 'true') dispatchPass({ type: 'NEXT_WORD' });
        else dispatchPass({ type: 'PICK', row: rowKey, value });
        return;
      }
      case 'formClear':
        take();
        if (rowKey) dispatchPass({ type: 'CLEAR', row: rowKey });
        return;
      case 'formSkip':
        if (isButton && !chip?.dataset.value) return; // Skip, Next ›, More…: their own Space
        take();
        dispatchPass({ type: 'SKIP_WORD' });
        return;
      case 'formPrevWord':
        take();
        dispatchPass({ type: 'PREV_WORD' });
        return;
      default:
        return;
    }
  };

  const content = (
    <WordRows
      key={id}
      view={view}
      id={id}
      rows={rows}
      focused={pass.row}
      arrival={pass.arrival}
      leaving={!asking}
      phone={phone}
      reduced={reduced}
      moreOpen={moreOpen}
      onMore={toggleMore}
    />
  );
  const footer = (
    <>
      <Button
        variant="text"
        aria-keyshortcuts={ariaKeys('formSkip')}
        onClick={() => dispatchPass({ type: 'SKIP_WORD' })}
        className={styles.skip}
      >
        Skip
        <Kbd>Space</Kbd>
      </Button>
      <Button
        variant="secondary"
        aria-keyshortcuts="Enter"
        onClick={() => dispatchPass({ type: 'NEXT_WORD' })}
        className={styles.next}
      >
        Next
        <Icon name="next" size={18} />
        <Kbd>Enter</Kbd>
      </Button>
    </>
  );
  const prev = () => dispatchPass({ type: 'PREV_WORD' });
  const close = () => dispatchPass({ type: 'END' });

  if (phone) {
    return (
      <SheetContent
        key={id}
        ref={setRoot}
        label={label}
        state={asking ? 'enter' : 'exit'}
        kicker={kicker}
        title={part?.text}
        onBack={m > 1 ? prev : undefined}
        backLabel="Previous word"
        backIcon="prev"
        onClose={close}
        footer={footer}
        onKeyDown={onKeys}
        data={{ 'data-sarf-pass': '' }}
      >
        {content}
      </SheetContent>
    );
  }
  return (
    <Card
      id={id}
      setRoot={setRoot}
      label={label}
      state={state}
      onKeys={onKeys}
      header={
        <div className={pop.header}>
          <Button
            variant="secondary"
            iconOnly
            aria-label="Previous word"
            aria-keyshortcuts={ariaKeys('formPrevWord')}
            disabled={m < 2}
            icon={<Icon name="prev" />}
            onClick={prev}
          />
          <div className={pop.title}>
            <span className={pop.caption}>{kicker}</span>
            <span lang="ar" className={pop.word}>
              {part?.text}
            </span>
          </div>
          <Button
            variant="ghost"
            iconOnly
            aria-label="Close"
            aria-keyshortcuts="Escape"
            icon={<Icon name="close" />}
            className={pop.close}
            onClick={close}
          />
        </div>
      }
      footer={footer}
    >
      {content}
    </Card>
  );
}

/** The desktop and iPad card: under the word (flip and shift, the caret), gliding to the next. */
function Card({
  id,
  setRoot,
  label,
  state,
  onKeys,
  header,
  footer,
  children,
}: {
  id: Id;
  setRoot: (el: HTMLDivElement | null) => void;
  label: string;
  state: 'enter' | 'exit';
  onKeys: (e: KeyboardEvent<HTMLElement>) => void;
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const caretRef = useRef<SVGSVGElement>(null);
  const { refs, floatingStyles, placement, middlewareData, isPositioned } = useFloating({
    placement: 'bottom',
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(G.labelPopover.offset),
      flip({ padding: G.labelPopover.viewportPadding }),
      shift({ padding: G.labelPopover.viewportPadding }),
      // Taller than the room under (or over) the word: the rows scroll, header and footer stay.
      size({
        padding: G.labelPopover.viewportPadding,
        apply({ availableHeight, elements }) {
          elements.floating.style.setProperty('--pass-room', `${Math.floor(availableHeight)}px`);
        },
      }),
      arrow({ element: caretRef }),
    ],
  });
  useLayoutEffect(() => {
    refs.setReference(columnOf(id));
  }, [id, refs]);
  // Glide between words (S2), never from wherever it was first placed.
  const [glide, setGlide] = useState(false);
  useEffect(() => {
    if (!isPositioned) return;
    const t = requestAnimationFrame(() => setGlide(true));
    return () => cancelAnimationFrame(t);
  }, [isPositioned]);
  const setFloating = refs.setFloating;
  const both = useCallback(
    (el: HTMLDivElement | null) => {
      setFloating(el);
      setRoot(el);
    },
    [setFloating, setRoot],
  );
  const above = placement.startsWith('top');
  const caretX = middlewareData.arrow?.x;
  return (
    <FloatingPortal>
      <div
        ref={both}
        role="dialog"
        aria-modal="false"
        aria-label={label}
        tabIndex={-1}
        data-sarf-pass=""
        data-own-keys=""
        data-motion={above ? 'pop-up' : 'pop'}
        data-state={state}
        inert={state === 'exit'}
        className={[pop.popover, styles.card, glide && 'm-glide'].filter(Boolean).join(' ')}
        style={
          {
            ...floatingStyles,
            width: G.labelPopover.roleIsm,
            transformOrigin: `${caretX === undefined ? '50%' : `${caretX + 9}px`} ${above ? '100%' : '0'}`,
          } as CSSProperties
        }
        onKeyDown={(e) => {
          onKeys(e);
          keepTabInside(e, e.currentTarget);
        }}
      >
        <svg
          ref={caretRef}
          aria-hidden="true"
          className={[pop.caret, above && pop.caretBelow, glide && 'm-glide']
            .filter(Boolean)
            .join(' ')}
          width="18"
          height="10"
          viewBox="0 0 18 10"
          style={{ left: caretX ?? 0 }}
        >
          <path d="M0 10 L9 1 L18 10" />
        </svg>
        {header}
        <GrowBody>{children}</GrowBody>
        <div className={styles.footer}>{footer}</div>
      </div>
    </FloatingPortal>
  );
}

/** The card's body: its height follows the rows (S4, `.m-grow`), and scrolls past the room. */
function GrowBody({ children }: { children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [h, setH] = useState<number | null>(null);
  const [growing, setGrowing] = useState(false);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    setH(el.offsetHeight);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div
      className={`${styles.body} m-grow`}
      data-growing={growing || undefined}
      style={h === null ? undefined : { height: h }}
      onTransitionStart={(e) => e.target === e.currentTarget && setGrowing(true)}
      onTransitionEnd={(e) => e.target === e.currentTarget && setGrowing(false)}
      onTransitionCancel={(e) => e.target === e.currentTarget && setGrowing(false)}
    >
      <div ref={inner}>{children}</div>
    </div>
  );
}

/**
 * One word's rows. They arrive as the card did: popped in with it, at once after a glide, fading
 * in staggered after the advance (S2, S7); they fade out while the advance waits. A row a pick
 * brings rises in, one that goes fades out (S4).
 */
function WordRows({
  view,
  id,
  rows,
  focused,
  arrival,
  leaving,
  phone,
  reduced,
  moreOpen,
  onMore,
}: {
  view: View;
  id: Id;
  rows: RowModel[];
  focused: string | null;
  arrival: SarfPassState['arrival'];
  leaving: boolean;
  phone: boolean;
  reduced: boolean;
  moreOpen: Record<string, boolean>;
  onMore: (key: string, to?: boolean) => void;
}) {
  const list = useExitList(rows, (r) => r.key, reduced ? 0 : DUR.fast);
  const node = view.doc.nodes[id];
  const attrs = node?.kind === 'leaf' ? (node.attrs as AttrMap | undefined) : undefined;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: focus moving between rows (Tab, a click) only tells the pass which row is current; the keys are the card's.
    <div
      className={styles.rows}
      // On a phone the sheet's content fades itself (S7); the card's rows do it here (S2).
      data-state={phone ? undefined : leaving ? 'exit' : 'enter'}
      data-arrival={phone ? undefined : arrival}
      inert={leaving}
      onFocus={(e) => {
        const row = (e.target as Element).closest('[data-pass-row]')?.getAttribute('data-pass-row');
        if (row && row !== usePass.getState().row) dispatchPass({ type: 'FOCUS_ROW', row });
      }}
    >
      <AppearProvider>
        {list.map(({ item, key, exiting }, i) => (
          <RowSlot key={key} exiting={exiting} index={i} rowKey={key} focused={key === focused}>
            {item.kind === 'sigha' ? (
              <GridRowView row={item} compact={phone} note={partialNote(attrs)} />
            ) : (
              <ChipRowView
                row={item}
                focused={key === focused}
                open={!!moreOpen[key]}
                onMore={(to) => onMore(key, to)}
              />
            )}
          </RowSlot>
        ))}
      </AppearProvider>
    </div>
  );
}

function RowSlot({
  exiting,
  index,
  rowKey,
  focused,
  children,
}: {
  exiting: boolean;
  index: number;
  rowKey: string;
  focused: boolean;
  children: ReactNode;
}) {
  const enter = useAppear('m-rise');
  return (
    <div
      className={[styles.row, exiting ? 'm-fade-out' : enter].filter(Boolean).join(' ')}
      data-pass-row={exiting ? undefined : rowKey}
      data-focused={focused || undefined}
      style={staggerIndex(index)}
      inert={exiting}
    >
      {children}
    </div>
  );
}

/** "TENSE · زمن الفعل": the row's name, then the course's Arabic. */
function Caption({ id, name, ar }: { id: string; name: string; ar: string }) {
  return (
    <span id={id} className={styles.caption}>
      {name} ·{' '}
      <span lang="ar" className={styles.captionAr}>
        {ar}
      </span>
    </span>
  );
}

function GridRowView({
  row,
  compact,
  note,
}: {
  row: Extract<RowModel, { kind: 'sigha' }>;
  compact: boolean;
  note: string | undefined;
}) {
  const capId = `pass-${row.key}`;
  return (
    <div className={styles.rowBody}>
      <Caption id={capId} name={row.name} ar={row.ar} />
      <SighaGrid
        value={row.value}
        disabled={row.disabled}
        label={`${row.name}, ${row.ar}`}
        compact={compact}
        note={note}
        onPick={(n) => dispatchPass({ type: 'PICK', row: row.key, value: String(n) })}
        onClear={() => dispatchPass({ type: 'CLEAR', row: row.key })}
      />
    </div>
  );
}

function ChipRowView({
  row,
  focused,
  open,
  onMore,
}: {
  row: ChipRow;
  focused: boolean;
  open: boolean;
  onMore: (to?: boolean) => void;
}) {
  const capId = `pass-${row.key}`;
  const shown = visibleChips(row, open && row.more?.kind === 'more');
  // The row's one Tab stop: its chosen chip, else its first.
  const stop = shown.find((c) => c.value === row.value)?.value ?? shown[0]?.value;
  const digit = (c: Chip) => {
    const i = shown.indexOf(c);
    return focused && i >= 0 && i < 9 ? String(i + 1) : undefined;
  };
  const chip = (c: Chip) => (
    <ChipButton
      key={c.value}
      chip={c}
      chosen={c.value === row.value}
      stop={c.value === stop}
      digit={digit(c)}
      onPick={() => dispatchPass({ type: 'PICK', row: row.key, value: c.value })}
    />
  );
  const groups = (gs: ChipGroup[]) =>
    gs.map((g) => (
      <div key={g.id} className={styles.group}>
        {g.head && (
          <span className={styles.groupHead}>
            <span lang="ar" className={styles.groupAr}>
              {g.head.ar}
            </span>
            {g.head.en && <span className={styles.groupEn}> · {g.head.en}</span>}
          </span>
        )}
        <div dir="rtl" className={styles.chips}>
          {g.chips.map(chip)}
        </div>
      </div>
    ));
  const more = row.more;
  const extra = more?.groups.flatMap((g) => g.chips) ?? [];
  // A value kept behind More… or Other kinds… still shows, beside the button.
  const kept =
    !open || more?.kind === 'search' ? extra.find((c) => c.value === row.value) : undefined;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a row of toggle buttons (one chosen, or none) is a group, not a fieldset of radios: choosing the chosen one clears it.
    <div role="group" aria-labelledby={capId} className={styles.rowBody}>
      <Caption id={capId} name={row.name} ar={row.ar} />
      {groups(row.groups)}
      {more && (
        <div dir="rtl" className={styles.chips}>
          {kept && chip(kept)}
          <button
            type="button"
            data-chip=""
            data-more={row.key}
            tabIndex={-1}
            aria-expanded={open}
            className={`${styles.more} m-state m-press`}
            onClick={() => onMore()}
          >
            {open && more.kind === 'more' ? 'Fewer' : more.label}
          </button>
        </div>
      )}
      {more && open && more.kind === 'more' && groups(more.groups)}
      {more && open && more.kind === 'search' && (
        <OtherKinds
          chips={extra}
          value={row.value}
          onPick={(v) => {
            onMore(false);
            dispatchPass({ type: 'PICK', row: row.key, value: v });
          }}
          onBack={() => onMore(false)}
        />
      )}
    </div>
  );
}

function ChipButton({
  chip,
  chosen,
  stop,
  digit,
  onPick,
}: {
  chip: Chip;
  chosen: boolean;
  stop: boolean;
  digit?: string;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      data-chip=""
      data-value={chip.value}
      tabIndex={stop ? 0 : -1}
      aria-pressed={chosen}
      aria-label={`${chip.ar}${chip.en ? `, ${chip.en}` : ''}`}
      aria-keyshortcuts={digit}
      className={`${styles.chip} m-state m-press`}
      onClick={onPick}
    >
      {digit && (
        <Kbd aria-hidden="true" className={styles.digit}>
          {digit}
        </Kbd>
      )}
      <span lang="ar" className={styles.chipAr}>
        {chip.ar}
      </span>
      {chip.en && <span className={styles.chipEn}>{chip.en}</span>}
    </button>
  );
}

/** Other kinds… (§2b): the rest of a noun's kinds as a search, as the role menu searches. */
function OtherKinds({
  chips,
  value,
  onPick,
  onBack,
}: {
  chips: Chip[];
  value: string | undefined;
  onPick: (v: string) => void;
  onBack: () => void;
}) {
  const [query, setQuery] = useState('');
  const classes = chips.map((c) => classOf(c.value)).filter((c): c is WordClass => !!c);
  const found = searchTerms(classes, query).map((c) => chips.find((x) => x.value === c.id) as Chip);
  return (
    <SearchMenu
      className={styles.search}
      groups={[
        {
          id: 'other',
          name: 'Other kinds',
          options: found.map((c) => ({
            id: c.value,
            name: `${c.ar}${c.en ? `, ${c.en}` : ''}`,
            current: c.value === value,
            label: (
              <span className={styles.option}>
                <span lang="ar" className={styles.chipAr}>
                  {c.ar}
                </span>
                {c.en && <span className={styles.chipEn}>{c.en}</span>}
              </span>
            ),
          })),
        },
      ]}
      query={query}
      onQuery={setQuery}
      onPick={onPick}
      onBack={onBack}
      label="Other kinds"
      placeholder="Search: علم, proper noun…"
      focusKey="other"
      empty="No kind matches."
    />
  );
}
