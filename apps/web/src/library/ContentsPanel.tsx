import { arrow, autoUpdate, FloatingPortal, offset, shift, useFloating } from '@floating-ui/react';
import {
  type AnalysisStatus,
  type BookContents,
  bodyOf,
  bookMeta,
  type ContentsGroup,
  capitalise,
  G,
  locate,
  where,
} from '@tarkeeb/core';
import {
  type CSSProperties,
  createContext,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router';
import type { BookSummary } from '../app/api.ts';
import { useGoTo } from '../editor/goTo.ts';
import { listMotion } from '../editor/keymap.ts';
import { Button, buttonClass } from '../ui/Button.tsx';
import { MEDIA, usePhone, useRail } from '../ui/breakpoints.ts';
import { keepTabInside } from '../ui/focus.ts';
import { Icon } from '../ui/Icon.tsx';
import { DUR, staggerIndex, useReducedMotion } from '../ui/motion.ts';
import { readAs } from '../ui/readAs.ts';
import { gridStep, rovingKey } from '../ui/roving.ts';
import { Sheet, SheetFooter, SheetHead, sheetPanel } from '../ui/Sheet.tsx';
import { Tabs } from '../ui/Tabs.tsx';
import {
  contentsOf,
  initialOf,
  openAt,
  percentDone,
  sentenceHref,
  statusText,
  tally,
  useBooks,
  useProgress,
} from './books.ts';
import styles from './ContentsPanel.module.css';
import { chapterMatches } from './chapterFilter.ts';
import { ProgressBar } from './ProgressBar.tsx';

/** A book with more chapters than this gets a filter field (Juz ʿAmma's 37 surahs, say). */
const FILTER_OVER = 12;

/** The square holding the panel's one Tab stop for squares (roving tabindex), by position. */
const SquareStop = createContext<{ stop: number | null; onFocus: (p: number) => void }>({
  stop: null,
  onFocus: () => {},
});

/** Shown: not inside a closed row (closed rows hide their contents, but keep them in the DOM). */
const shownIn = (root: HTMLElement, selector: string) =>
  [...root.querySelectorAll<HTMLElement>(selector)].filter(
    (el) => !el.parentElement?.closest('[data-acc]:not([data-open])'),
  );

type Tab = 'contents' | 'books';
const STATUS_WORD: Record<AnalysisStatus, string> = {
  not_started: 'not started',
  in_progress: 'started',
  complete: 'done',
};

export interface ContentsPanelProps {
  /** The book title button in the toolbar. */
  anchor: HTMLElement | null;
  /** The book open in the editor, and where in it. */
  slug: string;
  position: number;
  state: 'enter' | 'exit';
  onClose: () => void;
}

/**
 * The Contents panel (Book flow, frames A–E): under the book title in the toolbar. Contents lists
 * the book's chapters › sections (or runs of 20) › one square per sentence; Books switches book.
 * Picking a square goes there; Library and Vocab bank sit at the bottom.
 *
 * Keys (labelling flow v2, keymap section "Contents, vocab and terms"): the chapter filter has
 * focus when there is one, else the current sentence's square. The squares, the tabs and the book
 * list are each one Tab stop with a roving tabindex; ← → ↑ ↓ and h j k l move through them (and
 * up and down through the rows between), Enter opens, Esc closes and focus goes back to the title.
 * On touch the filter waits for a tap (the keyboard would cover the list): the square has focus.
 *
 * On a phone it is a full-height modal sheet (docs/HANDOFF-mobile.md §2b.1, frame MobContents): the
 * list fills the height, Library and Vocab bank stay at the bottom; ×, a drag down, Back, Esc and
 * the scrim close it. The keys are the same.
 */
export function ContentsPanel({ anchor, slug, position, state, onClose }: ContentsPanelProps) {
  const books = useBooks();
  const go = useGoTo();
  const reduced = useReducedMotion();
  const phone = usePhone();
  const rail = useRail();
  const [tab, setTab] = useState<Tab>('contents');
  const [viewSlug, setViewSlug] = useState(slug);
  // The body shown, and how it is moving (old out, then new in: Book flow motion, "Contents ↔ Books").
  const [shown, setShown] = useState<{
    tab: Tab;
    dir: 'fwd' | 'back' | null;
    phase: 'enter' | 'exit';
  }>({ tab: 'contents', dir: null, phase: 'enter' });
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const caretRef = useRef<SVGSVGElement>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const { refs, floatingStyles, middlewareData } = useFloating({
    placement: 'bottom',
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(G.contentsPanel.offset),
      shift({ padding: G.labelPopover.viewportPadding }),
      arrow({ element: caretRef }),
    ],
  });
  useLayoutEffect(() => {
    refs.setReference(anchor);
  }, [anchor, refs]);

  // Esc and clicks outside close it (the title button toggles it itself). On a phone the sheet's
  // scrim is the outside, and it closes on its click (a swipe closes nothing).
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (phone) return;
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || anchor?.contains(t)) return;
      close.current();
    };
    // Esc closes it wherever focus is (a picked row unmounts, leaving focus on the page).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close.current();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [anchor, phone]);
  // Focus starts in the panel; once the contents are there, ContentsTab moves it to the filter
  // (search first) or to the current sentence's square. A layout effect: before a phone's sheet
  // would put focus on its Close.
  useLayoutEffect(() => {
    if (!panelRef.current?.contains(document.activeElement)) {
      panelRef.current?.focus({ preventScroll: true });
    }
  }, []);

  const switchTo = (next: Tab, dir: 'fwd' | 'back', then?: () => void) => {
    setTab(next);
    window.clearTimeout(timer.current);
    if (reduced) {
      then?.();
      setShown({ tab: next, dir: null, phase: 'enter' });
      return;
    }
    setShown((s) => ({ ...s, dir, phase: 'exit' }));
    timer.current = window.setTimeout(() => {
      then?.();
      setShown({ tab: next, dir, phase: 'enter' });
    }, DUR.fast);
  };
  const pickBook = (s: string) => switchTo('contents', 'back', () => setViewSlug(s));
  const goTo = (s: string, p: number) => {
    onClose();
    go(sentenceHref(s, p));
  };

  const list = books.data ?? [];
  const viewed = list.find((b) => b.slug === viewSlug);
  const caretX = middlewareData.arrow?.x;

  const tabs = (
    <Tabs
      label="Contents or books"
      className={styles.tabs}
      value={tab}
      items={[
        { id: 'contents', label: 'Contents' },
        { id: 'books', label: 'Books' },
      ]}
      onChange={(id) => {
        if (id === tab) return;
        switchTo(id as Tab, id === 'books' ? 'fwd' : 'back');
      }}
    />
  );
  const body = (
    <div
      key={`${shown.tab}:${viewSlug}`}
      className={styles.body}
      data-step-dir={shown.dir ?? undefined}
      data-state={shown.phase}
    >
      {books.error ? (
        <p className={styles.note}>Could not load the books: {books.error.message}</p>
      ) : !books.data ? (
        <p className={styles.note}>Loading…</p>
      ) : shown.tab === 'books' ? (
        <BooksTab books={list} reading={slug} onPick={pickBook} />
      ) : viewed ? (
        <ContentsTab
          book={viewed}
          here={viewed.slug === slug ? position : viewed.position}
          other={viewed.slug !== slug}
          onGo={(p) => goTo(viewed.slug, p)}
        />
      ) : (
        <p className={styles.note}>This book is no longer in the Library.</p>
      )}
    </div>
  );
  const links = (
    <>
      <Link to="/" className={buttonClass('ghost', false, styles.footerLink)}>
        <Icon name="library" />
        Library
      </Link>
      <Link
        to="/vocab/isms"
        state={{ from: 'editor' }}
        className={buttonClass('ghost', false, styles.footerLink)}
      >
        <Icon name="vocab" />
        Vocab bank
      </Link>
    </>
  );

  if (phone) {
    const reading = list.find((b) => b.slug === slug);
    return (
      <Sheet modal full side={rail} state={state} label="Contents" onDismiss={onClose}>
        <div
          ref={(el) => {
            panelRef.current = el;
          }}
          data-contents=""
          tabIndex={-1}
          className={`${sheetPanel} ${styles.sheet}`}
        >
          <SheetHead
            kicker={reading ? `${reading.shortTitle} · where you are` : 'Where you are'}
            heading="Contents"
            onClose={onClose}
          />
          {/* The tabs scroll with the list, so a phone on its side still shows rows. */}
          <div className={styles.sheetScroll}>
            <div className={styles.sheetTabs}>{tabs}</div>
            {body}
          </div>
          <SheetFooter className={styles.sheetFooter}>{links}</SheetFooter>
        </div>
      </Sheet>
    );
  }

  return (
    <FloatingPortal>
      <div
        ref={(el) => {
          panelRef.current = el;
          refs.setFloating(el);
        }}
        role="dialog"
        aria-label="Contents"
        tabIndex={-1}
        data-contents=""
        data-motion="pop"
        data-state={state}
        inert={state === 'exit'}
        className={styles.panel}
        onKeyDown={(e) => keepTabInside(e, panelRef.current)}
        style={
          {
            ...floatingStyles,
            width: G.contentsPanel.width,
            transformOrigin: `${caretX === undefined ? '50%' : `${caretX + 9}px`} 0`,
          } as CSSProperties
        }
      >
        <svg
          ref={caretRef}
          aria-hidden="true"
          className={styles.caret}
          width="18"
          height="10"
          viewBox="0 0 18 10"
          style={{ left: caretX ?? 0 }}
        >
          <path d="M0 10 L9 1 L18 10" />
        </svg>
        <div className={styles.head}>
          {tabs}
          <Button
            variant="ghost"
            iconOnly
            aria-label="Close"
            icon={<Icon name="close" />}
            onClick={onClose}
          />
        </div>
        {body}
        <div className={styles.footer}>{links}</div>
      </div>
    </FloatingPortal>
  );
}

function ContentsTab({
  book,
  here,
  other,
  onGo,
}: {
  book: BookSummary;
  /** Where the learner is in this book; null for a book they have not opened. */
  here: number | null;
  /** Viewing a book other than the one in the editor (from the Books tab). */
  other: boolean;
  onGo: (position: number) => void;
}) {
  const progress = useProgress(book.slug);
  const statuses = progress.data?.statuses;
  const contents = contentsOf(book);
  const { names } = contents;
  // A book not opened yet starts (and its contents open) at sentence 1, with no "where you are".
  const start = here ?? openAt(book);
  const at = locate(contents, start);
  const w = where(book, start, book.sentenceCount);
  const [filter, setFilter] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);
  // The square last focused keeps the squares' Tab stop; it starts where you are.
  const [active, setActive] = useState<number>(start);
  // Rows opened or closed by hand; the rest follow "open where you are".
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const auto = new Set<string>();
  if (at.chapter) auto.add(`c:${at.chapter.key}`);
  if (at.section && at.chapter) auto.add(`s:${at.chapter.key}:${at.section.key}`);
  const isOpen = (key: string) => toggled[key] ?? auto.has(key);
  const toggle = (key: string) => setToggled((t) => ({ ...t, [key]: !isOpen(key) }));

  const q = filter.trim().toLowerCase();
  const showFilter = contents.chapters.length > FILTER_OVER;
  const chapters = contents.chapters.filter((c) => !showFilter || !q || chapterMatches(c, filter));
  const started = book.position !== null || book.doneCount > 0;

  const openSpans: { from: number; to: number }[] = [];
  const squares = (span: { from: number; to: number }, open: boolean) => {
    if (open) openSpans.push(span);
    return (
      <Squares
        span={span}
        statuses={statuses}
        here={here}
        noun={names.sentence.one}
        open={open}
        onGo={onGo}
      />
    );
  };

  /** A span's sections or runs (rows that open onto squares), or its squares. */
  const body = (
    span: { from: number; to: number; sections?: ContentsGroup[] },
    chapterKey: string,
    open: boolean,
  ): ReactNode => {
    const b = bodyOf(span, names);
    if (b.kind === 'squares') return squares(b, open);
    return b.groups.map((g) => {
      const key = `s:${chapterKey}:${g.key}`;
      const inside = here !== null && here >= g.from && here <= g.to;
      // The section, or run of 20, holding where you are (or start) starts open.
      const sOpen =
        toggled[key] ?? (auto.has(key) || (b.kind === 'runs' && start >= g.from && start <= g.to));
      const t = tally(statuses, g.from, g.to);
      return (
        <Row
          key={key}
          level="section"
          num={g.num}
          ar={g.titleAr}
          en={g.title}
          meta={`${t.done}/${t.total}`}
          current={inside}
          here={inside && !other}
          open={sOpen}
          onToggle={() => setToggled((tg) => ({ ...tg, [key]: !sOpen }))}
        >
          {squares(g, sOpen && open)}
        </Row>
      );
    });
  };

  const list = (
    // biome-ignore lint/a11y/noStaticElementInteractions: arrows and h j k l through rows and squares.
    <div ref={listRef} className={styles.list} onKeyDown={(e) => listKey(e)}>
      {contents.chapters.length === 0 ? (
        <div className={styles.flat}>{body({ from: 1, to: contents.total }, '', true)}</div>
      ) : (
        chapters.map((c) => {
          const key = `c:${c.key}`;
          const open = isOpen(key);
          const t = tally(statuses, c.from, c.to);
          const inside = here !== null && here >= c.from && here <= c.to;
          return (
            <Row
              key={key}
              level="chapter"
              num={c.num ?? c.key}
              ar={c.titleAr}
              en={c.title}
              meta={`${t.done}/${t.total}`}
              current={inside}
              here={inside && !other}
              open={open}
              onToggle={() => toggle(key)}
            >
              {body(c, c.key, open)}
            </Row>
          );
        })
      )}
      {showFilter && q && chapters.length === 0 && (
        <p className={styles.note}>
          No {names.chapter.one} matches “{filter}”.{readAs(filter)}
        </p>
      )}
    </div>
  );
  // The squares' Tab stop: the active square if it is shown, else the first shown one.
  const shown = (p: number) => openSpans.some((sp) => p >= sp.from && p <= sp.to);
  const stop = shown(active) ? active : (openSpans[0]?.from ?? null);

  // On open (and after picking a book): the filter if there is one, else the stop square — unless
  // focus is already somewhere in the panel (a tab, say).
  useEffect(() => {
    const a = document.activeElement;
    const panel = listRef.current?.closest<HTMLElement>('[data-contents]');
    if (a && a !== document.body && a !== panel && panel?.contains(a)) return;
    // On touch the filter waits for a tap: focused, the keyboard would cover the list.
    const touch = typeof matchMedia === 'function' && matchMedia(MEDIA.touch).matches;
    if (filterRef.current && !touch) filterRef.current.focus({ preventScroll: true });
    else listRef.current?.querySelector<HTMLElement>('[data-square][tabindex="0"]')?.focus();
  }, []);

  /**
   * ← → (h l) step through the shown squares in sentence order; ↑ ↓ (k j) go to the square above
   * or below in the same block, and past a block's edge to the row before or after it. Rows step
   * up and down in reading order (a row's open contents follow it). Structural, not measured
   * across blocks, so it holds while a row is still opening.
   */
  function listKey(e: ReactKeyboardEvent<HTMLDivElement>) {
    const root = listRef.current;
    const t = e.target as HTMLElement;
    if (!root || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!t.matches('[data-row], [data-square]')) return;
    const m = listMotion(e);
    if (!m) return;
    const order = shownIn(root, '[data-row], [data-squares][data-open] [data-square]');
    const squares = order.filter((el) => el.hasAttribute('data-square'));
    const at = (i: number) => order[i] ?? null;
    let to: HTMLElement | null = null;
    if (m === 'first' || m === 'last') to = gridStep(squares.length ? squares : order, t, m);
    else if (!t.hasAttribute('data-square')) {
      if (m === 'up' || m === 'down') to = at(order.indexOf(t) + (m === 'down' ? 1 : -1));
    } else if (m === 'left' || m === 'right') to = gridStep(squares, t, m);
    else {
      const block = [
        ...(t.closest('[data-squares]')?.querySelectorAll<HTMLElement>('[data-square]') ?? []),
      ];
      to = gridStep(block, t, m);
      if (!to && block.length) {
        to =
          m === 'down'
            ? at(order.indexOf(block.at(-1) as HTMLElement) + 1)
            : at(order.indexOf(block[0] as HTMLElement) - 1);
      }
    }
    if (!to) return;
    e.preventDefault();
    to.focus();
    to.scrollIntoView?.({ block: 'nearest' });
  }

  return (
    <SquareStop.Provider value={{ stop, onFocus: setActive }}>
      <div className={styles.bookHead}>
        <div className={styles.bookTop}>
          <span className={styles.titles}>
            {book.titleAr && (
              <span lang="ar" dir="rtl" className={styles.bookAr}>
                {book.titleAr}
              </span>
            )}
            {book.title && <span className={styles.bookEn}>{book.title}</span>}
          </span>
          <span className={styles.progress}>
            <span className={styles.progressText}>{statusText(book)}</span>
            <ProgressBar small percent={percentDone(book)} />
          </span>
        </div>
        {other && (
          <Button variant="primary" className={styles.continue} onClick={() => onGo(start)}>
            <span className={styles.ellipsis}>
              {started ? 'Continue at ' : 'Start at '}
              {w.label} · {w.title}
            </span>
            <Icon name="forward" />
          </Button>
        )}
        {showFilter && (
          <label className={styles.filter}>
            <Icon name="search" />
            <span className="visually-hidden">Filter {names.chapter.many}</span>
            <input
              ref={filterRef}
              type="search"
              autoCapitalize="none"
              autoCorrect="off"
              value={filter}
              placeholder={`Filter ${names.chapter.many} (Arabic, English or number)`}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={(e) => {
                // ↓: to the first chapter that matches.
                if (e.key !== 'ArrowDown' || !listRef.current) return;
                const first = gridStep(shownIn(listRef.current, '[data-row]'), null, 'first');
                if (first) {
                  e.preventDefault();
                  first.focus();
                }
              }}
            />
          </label>
        )}
      </div>
      {list}
      <Legend />
    </SquareStop.Provider>
  );
}

function Row({
  level,
  num,
  ar,
  en,
  meta,
  current,
  here = false,
  open,
  onToggle,
  children,
}: {
  level: 'chapter' | 'section';
  num: string | null;
  ar: string | null;
  /** English title, when the book has one (titles are never machine-translated). */
  en: string | null;
  meta: string;
  /** Holds the sentence the learner is at (tinted). */
  current: boolean;
  /** Shows the "Here" chip while closed. */
  here?: boolean;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className={styles.rowWrap}>
      <button
        type="button"
        className={`${styles.row} ${styles[level]} m-state`}
        data-row=""
        data-current={current || undefined}
        aria-expanded={open}
        onClick={onToggle}
      >
        {level === 'chapter' ? (
          <span className={styles.numBadge}>{num}</span>
        ) : (
          <span className={styles.subNum}>{num ?? '—'}</span>
        )}
        <span className={styles.names}>
          {ar && (
            <span lang="ar" dir="rtl" className={level === 'chapter' ? styles.ar : styles.arSm}>
              {ar}
            </span>
          )}
          {en && <span className={styles.en}>{en}</span>}
        </span>
        {here && !open && <span className={styles.chip}>Here</span>}
        <span className={styles.meta}>{meta}</span>
        <Icon
          name="next"
          className={styles.chev}
          style={{ transform: `rotate(${open ? 90 : 0}deg)` }}
        />
      </button>
      <div className={styles.acc} data-acc="" data-open={open || undefined}>
        <div>
          <div className={styles.accIn}>{children}</div>
        </div>
      </div>
    </div>
  );
}

function Squares({
  span,
  statuses,
  here,
  noun,
  open,
  onGo,
}: {
  span: { from: number; to: number };
  statuses: AnalysisStatus[] | undefined;
  here: number | null;
  noun: string;
  open: boolean;
  onGo: (position: number) => void;
}) {
  const { stop, onFocus } = useContext(SquareStop);
  const items: ReactNode[] = [];
  for (let p = span.from; p <= span.to; p++) {
    const n = p - span.from + 1;
    const status = statuses?.[p - 1] ?? 'not_started';
    const isHere = p === here;
    items.push(
      <button
        key={p}
        type="button"
        className={`${styles.square} m-state m-press`}
        data-status={status}
        aria-current={isHere ? 'location' : undefined}
        aria-label={`${capitalise(noun)} ${n}, ${STATUS_WORD[status]}${isHere ? ', where you are' : ''}`}
        style={staggerIndex(n - 1)}
        data-square=""
        tabIndex={open && p === stop ? 0 : -1}
        onFocus={() => onFocus(p)}
        onClick={() => onGo(p)}
      >
        {n}
      </button>,
    );
  }
  return (
    <div
      className={styles.squares}
      data-squares=""
      data-open={open || undefined}
      data-stagger={open ? '' : undefined}
    >
      {items}
    </div>
  );
}

function Legend() {
  return (
    <div aria-hidden="true" className={styles.legend}>
      <span className={styles.key}>
        <span className={styles.swatch} data-status="not_started" />
        Not started
      </span>
      <span className={styles.key}>
        <span className={styles.swatch} data-status="in_progress" />
        Started
      </span>
      <span className={styles.key}>
        <span className={styles.swatch} data-status="complete" />
        Done
      </span>
      <span className={styles.key}>
        <span className={styles.swatch} data-here="" />
        Where you are
      </span>
    </div>
  );
}

function BooksTab({
  books,
  reading,
  onPick,
}: {
  books: BookSummary[];
  /** The book open in the editor. */
  reading: string;
  onPick: (slug: string) => void;
}) {
  // One Tab stop for the list (roving): the book you are reading, or the one arrowed to.
  const [stop, setStop] = useState(
    books.some((b) => b.slug === reading) ? reading : books[0]?.slug,
  );
  const root = useRef<HTMLDivElement>(null);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: ↑ ↓ (j k) move along the book buttons.
    <div
      ref={root}
      className={styles.books}
      onKeyDown={(e) => {
        const rows = [...(root.current?.querySelectorAll<HTMLElement>('[data-book]') ?? [])];
        const to = rovingKey(e, rows, { vertical: true });
        if (to) setStop(to.dataset.book);
      }}
    >
      <p className={styles.hint}>Pick a book to see its contents.</p>
      {books.map((b) => (
        <button
          key={b.slug}
          type="button"
          className={`${styles.bookRow} m-state`}
          data-current={b.slug === reading || undefined}
          data-book={b.slug}
          tabIndex={b.slug === stop ? 0 : -1}
          onFocus={() => setStop(b.slug)}
          onClick={() => onPick(b.slug)}
        >
          <span aria-hidden="true" className={styles.coverSm}>
            <span lang="ar">{initialOf(b)}</span>
          </span>
          <span className={styles.names}>
            <span className={styles.bookLine}>
              {b.titleAr && (
                <span lang="ar" dir="rtl" className={styles.ar}>
                  {b.titleAr}
                </span>
              )}
              {b.title && <span className={styles.bookEnSm}>{b.title}</span>}
            </span>
            <span className={styles.meta}>
              {statusText(b)} · {bookMeta(b.contents as BookContents | null, b.sentenceCount)}
            </span>
          </span>
          {b.slug === reading && <span className={styles.chip}>Reading</span>}
          <Icon name="next" className={styles.chev} />
        </button>
      ))}
    </div>
  );
}
