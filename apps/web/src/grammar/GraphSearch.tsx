import { type FillAnswer, type GraphTerm, graphTermOf, searchGraph } from '@tarkeeb/core';
import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type KeyId, matchKey } from '../editor/keymap.ts';
import { useAppear } from '../render/appear.tsx';
import { Chip } from '../ui/Chip.tsx';
import { Collapse } from '../ui/Collapse.tsx';
import { Crossfade } from '../ui/Crossfade.tsx';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { Kbd } from '../ui/Kbd.tsx';
import { DUR, ROW_EXIT, staggerIndex, useLinger, usePresence } from '../ui/motion.ts';
import { useSlashToSearch } from '../ui/roving.ts';
import { typesDigit } from '../ui/schemeDigits.ts';
import styles from './GraphSearch.module.css';
import {
  askable,
  askKinds,
  countsLine,
  noMatch,
  type ResultGroup,
  resultGroups,
  resultsLine,
  SEARCH_PLACEHOLDER,
  SUGGESTIONS,
} from './search.ts';

/**
 * The Grammar map's search card (docs/HANDOFF-grammar-search.md §6a): a combobox over every role,
 * construction, category and word class; once a term is picked (the focus view), its chip, the
 * question "Can X be a Y?" with a field of its own (only the other side's kinds) and the answer.
 * Focus never leaves a field for its list: a highlight moves instead (ui/SearchMenu's pattern).
 */
export interface GraphSearchProps {
  /** The focus view's term; null on the map, the overview and a construction. */
  centre: GraphTerm | null;
  asked: GraphTerm | null;
  answer: FillAnswer | null;
  inputRef: RefObject<HTMLInputElement | null>;
  askRef: RefObject<HTMLInputElement | null>;
  /** Show this term's links: enter the focus view, or walk in it. */
  onPick(id: string): void;
  /** × on the chip, or Backspace in the empty field: back to where the walk started. */
  onDrop(): void;
  /** Ask about a term (null drops the question). */
  onAsk(id: string | null): void;
  /** The highlighted result: lay its focus view out ahead of time. */
  onAhead(id: string): void;
  /** Esc in an empty field: focus goes to the centre node, else to the canvas. */
  onLeave(): void;
  announce(text: string): void;
}

const suggestions = (): ResultGroup[] => [
  {
    id: 'try',
    caption: 'Try',
    terms: SUGGESTIONS.map((id) => graphTermOf(id)).filter((t): t is GraphTerm => Boolean(t)),
  },
];

/** What a field's list shows: results, the suggestions, or a hint. */
interface Listing {
  groups: ResultGroup[];
  /** Shown instead of options when the field is empty and has no suggestions. */
  hint?: string;
}

/** A search field over terms: its query, its list's highlight and the keys of §7. */
function useTermField({
  listing,
  onPick,
  onLeave,
  onKey,
  onAhead,
  announce,
}: {
  listing: (q: string) => Listing;
  onPick(id: string): void;
  onLeave(): void;
  /** Keys the field itself answers first (Tab, Backspace); true when handled. */
  onKey?(k: KeyId | undefined, e: KeyboardEvent<HTMLInputElement>, q: string): boolean;
  onAhead?(id: string): void;
  announce(text: string): void;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  // The options rise in only as the list opens; the results of a new query appear at once.
  const [openedWith, setOpenedWith] = useState<string | null>(null);
  const { groups, hint } = useMemo(() => listing(q), [listing, q]);
  const flat = useMemo(() => groups.flatMap((g) => g.terms), [groups]);
  const [hl, setHl] = useState({ q, index: 0 });
  const active = hl.q === q && hl.index < flat.length ? hl.index : 0;
  const expanded = open && (flat.length > 0 || q.trim() !== '' || Boolean(hint));

  const openList = (with_ = q) => {
    if (open) return;
    setOpen(true);
    setOpenedWith(with_);
  };
  const pick = (i: number) => {
    const t = flat[i];
    if (!t) return;
    setQ('');
    setOpen(false);
    onPick(t.id);
  };

  // The results count, once typing stops (§8).
  // biome-ignore lint/correctness/useExhaustiveDependencies: announced per query, not per render.
  useEffect(() => {
    if (!q.trim()) return;
    const t = window.setTimeout(() => announce(resultsLine(flat.length)), DUR.moderate);
    return () => window.clearTimeout(t);
  }, [q]);

  const ahead = expanded ? flat[active]?.id : undefined;
  useEffect(() => {
    if (ahead) onAhead?.(ahead);
  }, [ahead, onAhead]);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.altKey) return;
    const k = matchKey(e, 'grammarField')?.id;
    if (onKey?.(k, e, q)) return;
    if (k === 'graphFieldEscape') {
      // Clear the text, then leave the field; the list closes with it.
      e.preventDefault();
      e.stopPropagation();
      if (q) setQ('');
      else {
        setOpen(false);
        onLeave();
      }
      return;
    }
    if (!expanded || !flat.length) {
      if (k === 'graphDown' && !open) {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (k === 'graphDown' || k === 'graphUp') {
      e.preventDefault();
      const by = k === 'graphDown' ? 1 : -1;
      setHl({ q, index: (active + by + flat.length) % flat.length });
    } else if (k === 'graphPickDigit' && !typesDigit(e.key, q)) {
      // 3 and 7 type once a query has begun: ع and ح of the Latin scheme (ui/schemeDigits.ts).
      e.preventDefault();
      pick(Number(e.code.at(-1)) - 1);
    } else if (k === 'graphPick') {
      e.preventDefault();
      pick(active);
    }
  };

  return {
    q,
    focused,
    expanded,
    groups,
    hint,
    flat,
    active,
    stagger: expanded && q === openedWith,
    highlight: (index: number) => setHl({ q, index }),
    pick,
    input: {
      value: q,
      onChange: (e: { target: { value: string } }) => {
        setQ(e.target.value);
        openList(e.target.value);
      },
      onKeyDown,
      onFocus: () => {
        setFocused(true);
        openList();
      },
      onClick: () => openList(),
      onBlur: () => {
        setFocused(false);
        setOpen(false);
      },
    },
  };
}

type Field = ReturnType<typeof useTermField>;

/** A term's Arabic in a list or a path: a role as its case-coloured chip, the rest as plain text. */
function TermAr({ t }: { t: GraphTerm }) {
  if (t.kind === 'role')
    return (
      <Chip kind="role" case={t.colour} className={styles.rowChip}>
        {t.ar}
      </Chip>
    );
  return (
    <span lang="ar" dir="rtl" className={styles.ar}>
      {t.ar}
    </span>
  );
}

const KIND_NAME: Record<GraphTerm['kind'], string> = {
  role: 'role',
  cx: 'construction',
  cat: 'category',
  class: 'word class',
};

/** A field's list: grouped rows, the highlight on one, digits on the first nine (row 48). */
function TermList({ id, label, field }: { id: string; label: string; field: Field }) {
  const presence = usePresence(field.expanded, DUR.fast);
  // While it pops out, the list keeps what it last showed (a pick clears the query at once).
  const last = useRef<Pick<Field, 'groups' | 'hint' | 'q'>>(field);
  if (field.expanded) last.current = { groups: field.groups, hint: field.hint, q: field.q };
  const { groups, hint, q } = field.expanded ? field : last.current;
  const optionId = (i: number) => `${id}-o${i}`;

  useEffect(() => {
    if (field.expanded)
      document.getElementById(optionId(field.active))?.scrollIntoView?.({ block: 'nearest' });
  });

  if (!presence.mounted) return null;
  let i = 0;
  return (
    <div className={styles.list} data-motion="pop" data-state={presence.state}>
      {groups.length > 0 ? (
        <div
          id={id}
          role="listbox"
          aria-label={label}
          className={styles.groups}
          data-stagger={field.stagger ? '' : undefined}
        >
          {groups.map((g, gi) => (
            // biome-ignore lint/a11y/useSemanticElements: option groups inside a listbox are role="group" (ARIA); a fieldset may not sit there.
            <div
              key={g.id}
              role="group"
              aria-labelledby={`${id}-${g.id}`}
              className={styles.group}
              style={staggerIndex(gi)}
            >
              <div id={`${id}-${g.id}`} className={styles.groupHead}>
                {g.caption}
              </div>
              {g.terms.map((t) => {
                const index = i++;
                const on = field.expanded && index === field.active;
                return (
                  // biome-ignore lint/a11y/useKeyWithClickEvents: keys go to the combobox field (aria-activedescendant); the option never takes focus.
                  <div
                    key={t.id}
                    id={optionId(index)}
                    role="option"
                    tabIndex={-1}
                    aria-selected={on}
                    aria-label={`${t.ar}${t.en ? `, ${t.en}` : ''} (${KIND_NAME[t.kind]}): used in ${t.usedIn}, takes ${t.takes}`}
                    data-term={t.id}
                    className={`${styles.row} m-state`}
                    onMouseDown={(e) => e.preventDefault()}
                    onPointerMove={() => !on && field.highlight(index)}
                    onClick={() => field.pick(index)}
                  >
                    {index < 9 && !typesDigit(String(index + 1), q) ? (
                      <Kbd aria-hidden="true" className={styles.digit}>
                        {index + 1}
                      </Kbd>
                    ) : (
                      <span className={styles.digitGap} aria-hidden="true" />
                    )}
                    <TermAr t={t} />
                    <span className={styles.rowEn}>{t.en}</span>
                    <span className={styles.counts}>{countsLine(t)}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <p id={id} role="status" className={styles.empty}>
          {q.trim() ? noMatch(q) : hint}
        </p>
      )}
    </div>
  );
}

/** A picked term in a field: lands (a role) or rises in, crossfades to the next, fades out (row 49). */
function TermChip({
  term,
  state,
  onClear,
}: {
  term: GraphTerm;
  state: 'enter' | 'exit';
  onClear(): void;
}) {
  const enter = useAppear(term.kind === 'role' ? 'm-land' : 'm-rise');
  return (
    <Chip
      kind="role"
      case={term.kind === 'role' ? term.colour : 'none'}
      className={`${styles.chip} ${state === 'exit' ? 'm-fade-out' : enter}`}
      // The field reads left to right: × at the chip's end.
      dir="ltr"
      data-term={term.id}
    >
      <span lang="ar" dir="rtl" className={`${styles.chipAr} m-xfade`}>
        <Crossfade text={term.id}>{term.ar}</Crossfade>
      </span>
      <button
        type="button"
        className={styles.chipX}
        aria-label={`Clear ${term.ar}`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClear}
      >
        <Icon name="close" size={16} />
      </button>
    </Chip>
  );
}

const VERDICT_ICON: Partial<Record<FillAnswer['verdict'], IconName>> = {
  yes: 'check',
  only: 'help',
  some: 'help',
  no: 'close',
};

/** The answer: its head line with the verdict's icon, the reason, the registry's note, the path. */
function Answer({ answer, state }: { answer: FillAnswer; state: 'enter' | 'exit' }) {
  const enter = useAppear('m-rise');
  const icon = VERDICT_ICON[answer.verdict];
  const path = (answer.paths[0] ?? [])
    .map((id) => graphTermOf(id))
    .filter((t): t is GraphTerm => Boolean(t));
  return (
    <div
      className={`${styles.answer} ${state === 'exit' ? 'm-fade-out' : enter}`}
      data-verdict={answer.verdict}
      data-answer=""
    >
      <div className={`${styles.answerBody} m-xfade`}>
        <Crossfade text={`${answer.role}>${answer.filler}`}>
          <span className={styles.answerHead}>
            {icon && (
              <span className={styles.verdict} data-verdict={answer.verdict}>
                <Icon name={icon} size={16} />
              </span>
            )}
            <span>{answer.head}</span>
          </span>
          {answer.body && <span className={styles.answerLine}>{answer.body}</span>}
          {answer.note && <span className={styles.answerNote}>{answer.note}</span>}
          {path.length > 1 && (
            <span className={styles.path} dir="rtl" data-stagger={enter ? '' : undefined}>
              <span className="visually-hidden" dir="ltr">
                Path:
              </span>
              {path.map((t, k) => (
                <span key={t.id} className={styles.pathStep} style={staggerIndex(k)}>
                  {k > 0 && (
                    <span className={styles.arrow} aria-hidden="true">
                      ←
                    </span>
                  )}
                  <Chip
                    kind="role"
                    case={t.kind === 'role' ? t.colour : 'none'}
                    className={styles.pathChip}
                  >
                    {t.ar}
                  </Chip>
                </span>
              ))}
            </span>
          )}
        </Crossfade>
      </div>
    </div>
  );
}

/** The question row, under the field once a term is picked (row 50). */
function QuestionRow({ state, children }: { state: 'enter' | 'exit'; children: ReactNode }) {
  // It opens when a term is picked, not when the page loads on a focus view's address.
  const animate = useAppear('on') === 'on';
  if (!animate) return <div className={styles.questionWrap}>{children}</div>;
  return (
    <div className={styles.questionWrap}>
      <Collapse state={state}>{children}</Collapse>
    </div>
  );
}

export function GraphSearch({
  centre,
  asked,
  answer,
  inputRef,
  askRef,
  onPick,
  onDrop,
  onAsk,
  onAhead,
  onLeave,
  announce,
}: GraphSearchProps) {
  const base = useId();
  const listId = `${base}-results`;
  const askListId = `${base}-ask`;
  useSlashToSearch(inputRef);

  const search = useTermField({
    listing: useCallback(
      (q: string): Listing => ({
        groups: q.trim() ? resultGroups(q, searchGraph(q)) : suggestions(),
      }),
      [],
    ),
    onPick,
    onLeave,
    onAhead,
    announce,
    onKey: (k, e, q) => {
      if (k === 'graphToAsk' && centre && askable(centre) && askRef.current) {
        e.preventDefault();
        askRef.current.focus();
        return true;
      }
      if (k === 'graphDrop' && !q && centre) {
        e.preventDefault();
        onDrop();
        return true;
      }
      return false;
    },
  });

  const centreKinds = centre ? askKinds(centre).join(',') : '';
  const ask = useTermField({
    listing: useCallback(
      (q: string): Listing => {
        const kinds = centreKinds.split(',') as ReturnType<typeof askKinds>;
        if (!q.trim())
          return {
            groups: [],
            hint:
              centreKinds === 'role'
                ? 'Type a role.'
                : 'Type a category, a construction or a word class.',
          };
        return { groups: resultGroups(q, searchGraph(q, kinds)) };
      },
      [centreKinds],
    ),
    onPick: (id) => onAsk(id),
    onLeave,
    announce,
  });

  const chip = useLinger(centre, DUR.fast);
  const row = usePresence(Boolean(centre), ROW_EXIT);
  const rowTerm = useLinger(centre, ROW_EXIT).value;
  const askedChip = useLinger(asked, DUR.fast);
  const shownAnswer = useLinger(answer, DUR.fast);

  const askField = rowTerm && (
    <span className={styles.askField}>
      {askedChip.value && (
        <TermChip
          term={askedChip.value}
          state={askedChip.state}
          onClear={() => {
            onAsk(null);
            askRef.current?.focus();
          }}
        />
      )}
      <input
        ref={askRef}
        type="text"
        className={styles.askInput}
        role="combobox"
        aria-label={
          rowTerm.kind === 'role' ? `Can what be a ${rowTerm.ar}?` : `Can ${rowTerm.ar} be a what?`
        }
        aria-expanded={ask.expanded}
        aria-controls={askListId}
        aria-autocomplete="list"
        aria-activedescendant={
          ask.expanded && ask.flat.length ? `${askListId}-o${ask.active}` : undefined
        }
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder={askedChip.value ? '' : 'what'}
        {...ask.input}
      />
    </span>
  );
  const centreChip = rowTerm && (
    <Chip
      kind="role"
      case={rowTerm.kind === 'role' ? rowTerm.colour : 'none'}
      className={styles.questionChip}
    >
      {rowTerm.ar}
    </Chip>
  );

  return (
    <search className={styles.card} aria-label="Search the grammar">
      <label className={styles.field}>
        <Icon name="search" className={styles.fieldIcon} />
        {chip.value && <TermChip term={chip.value} state={chip.state} onClear={onDrop} />}
        <input
          ref={inputRef}
          type="text"
          className={styles.input}
          role="combobox"
          aria-label="Search the grammar"
          aria-expanded={search.expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            search.expanded && search.flat.length ? `${listId}-o${search.active}` : undefined
          }
          aria-keyshortcuts="/"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={chip.value ? '' : SEARCH_PLACEHOLDER}
          {...search.input}
        />
        {!search.focused && (
          <Kbd aria-hidden="true" className={styles.key}>
            /
          </Kbd>
        )}
      </label>
      <TermList id={listId} label="Grammar terms" field={search} />
      {row.mounted && rowTerm && (
        <QuestionRow state={row.state}>
          {askable(rowTerm) ? (
            <div className={styles.question}>
              <span>Can</span>
              {rowTerm.kind === 'role' ? (
                <>
                  {askField}
                  <span>be a</span>
                  {centreChip}
                  <span>?</span>
                </>
              ) : (
                <>
                  {centreChip}
                  <span>be a</span>
                  {askField}
                  <span>?</span>
                </>
              )}
              {!ask.focused && (
                <Kbd aria-hidden="true" className={`${styles.key} ${styles.askKey}`}>
                  c
                </Kbd>
              )}
            </div>
          ) : (
            <p className={styles.question}>Nothing can fill a {rowTerm.ar} in the registry.</p>
          )}
        </QuestionRow>
      )}
      {centre && <TermList id={askListId} label="Terms to ask about" field={ask} />}
      {shownAnswer.value && <Answer answer={shownAnswer.value} state={shownAnswer.state} />}
    </search>
  );
}
