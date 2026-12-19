import { arabicReading } from '@tarkeeb/core';
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useTouch } from './breakpoints.ts';
import { Icon } from './Icon.tsx';
import { Kbd } from './Kbd.tsx';
import styles from './SearchMenu.module.css';
import { typesDigit } from './schemeDigits.ts';

/**
 * A search-first menu (labelling flow v2, the shared contract): a combobox field that has focus
 * from the moment the menu opens, over a listbox of options in labelled groups. Focus never leaves
 * the field; a highlight (`aria-activedescendant`) moves instead.
 *
 * In the field: ↑ ↓, Ctrl+J / Ctrl+K and Ctrl+N / Ctrl+P move the highlight; with an empty field
 * ← → move it too (right to left: ← is the next option). Enter picks the highlighted option; the
 * highlight starts on the top result and goes back to it whenever the query changes. 1–9 pick the
 * first nine options (shown as small key hints) and are never typed into the field, except 3 and
 * 7 once a query has begun: they are letters of the Latin scheme (ع, ح), see `typesDigit`.
 * Backspace in an empty field steps back (`onBack`). Esc is left to the popover, which closes and
 * returns focus.
 *
 * A query typed in Latin letters is also read as Arabic (core text/latin.ts), so every menu finds
 * Arabic from a Latin keyboard. When nothing matches, the menu says how it read the query.
 */
export interface SearchOption {
  id: string;
  /** What the option shows. */
  label: ReactNode;
  /** Accessible name; defaults to the label's text. */
  name?: string;
  title?: string;
  lang?: string;
  className?: string;
  style?: CSSProperties;
  disabled?: boolean;
  /** The node's stored value: a tick, independent of the option Enter would pick. */
  current?: boolean;
  /** Extra attributes for tests and styling (data-fit, data-role-chip…). */
  data?: Record<`data-${string}`, string>;
}

export interface SearchGroup {
  id: string;
  /** The group's accessible name. */
  name: string;
  /** Its visible heading. */
  head?: ReactNode;
  options: SearchOption[];
}

export interface SearchMenuProps {
  groups: SearchGroup[];
  query: string;
  onQuery: (q: string) => void;
  onPick: (id: string) => void;
  /** Backspace in the empty field (role → type; a group's role → its construction). */
  onBack?: () => void;
  /** Undo the previous pick only when the field has no text-edit history. */
  onUndo?: () => boolean;
  /** Sees each key in the field first; true when it handled the key (the menu then ignores it). */
  onKey?: (e: KeyboardEvent<HTMLInputElement>) => boolean;
  /** The field's accessible name and placeholder. */
  label: string;
  placeholder: string;
  /** The field takes focus on mount and whenever this changes (a glide to another node); null
   * keeps focus where it is. */
  focusKey?: unknown;
  /** Shown when no option matches. */
  empty?: ReactNode;
  searchAction?: ReactNode;
  /** Optional controls below the field, outside the listbox. */
  tools?: ReactNode;
  /** Under the options (e.g. "Untyped group"). */
  footer?: ReactNode;
  /** Writing direction of the option rows (chips of Arabic terms run right to left). */
  dir?: 'rtl' | 'ltr';
  /** Options as wrapping chips (default) or a single column. */
  layout?: 'chips' | 'list';
  className?: string;
  /** A different browse list in the same search resets the highlight. */
  scope?: string;
}

const DIGITS = /^(?:Digit|Numpad)([1-9])$/;

export function SearchMenu({
  groups,
  query,
  onQuery,
  onPick,
  onBack,
  onUndo,
  onKey,
  label,
  placeholder,
  focusKey,
  empty,
  searchAction,
  tools,
  footer,
  dir = 'rtl',
  layout = 'chips',
  className,
  scope,
}: SearchMenuProps) {
  const base = useId();
  const touch = useTouch();
  const input = useRef<HTMLInputElement>(null);
  const textEdited = useRef(false);
  const flat = groups.flatMap((g) => g.options);
  const firstEnabled = Math.max(
    0,
    flat.findIndex((o) => !o.disabled),
  );
  // The highlight belongs to a query: a new query starts again at the top result.
  const [hl, setHl] = useState({ query, scope, index: firstEnabled, focusKey });
  const active =
    hl.query === query && hl.scope === scope && hl.focusKey === focusKey && hl.index < flat.length
      ? hl.index
      : firstEnabled;
  const optionId = (i: number) => `${base}-o${i}`;

  const touchNow = useRef(touch);
  touchNow.current = touch;
  useLayoutEffect(() => {
    // Focus moves in at once, before the menu is painted, so no key can slip past it
    // (preventScroll: the popover is already placed under its node).
    // A null key means "not now" (the menu is leaving).
    if (focusKey === null) return;
    textEdited.current = false;
    // On touch the field waits for a tap (the phone's keyboard would cover half the screen on
    // every advance): focus goes to the menu's dialog instead, so it is still inside.
    if (touchNow.current) {
      const box = input.current?.closest<HTMLElement>('[role="dialog"]');
      if (box && !box.contains(document.activeElement)) box.focus({ preventScroll: true });
      return;
    }
    input.current?.focus({ preventScroll: true });
  }, [focusKey]);

  useEffect(() => {
    // The highlight follows keys; on touch it would pull the list back while a finger scrolls it.
    if (touchNow.current) return;
    document.getElementById(optionId(active))?.scrollIntoView?.({ block: 'nearest' });
  });

  const step = (from: number, by: 1 | -1) => {
    for (let k = 1; k <= flat.length; k++) {
      const i = (((from + by * k) % flat.length) + flat.length) % flat.length;
      if (!flat[i]?.disabled) return i;
    }
    return from;
  };
  const go = (i: number) => setHl({ query, scope, index: i, focusKey });
  const pick = (i: number) => {
    const o = flat[i];
    if (o && !o.disabled) onPick(o.id);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.altKey || e.nativeEvent.isComposing) return;
    if (ctrl && !e.shiftKey && e.code === 'KeyZ' && !query && !textEdited.current && onUndo?.()) {
      e.preventDefault();
      return;
    }
    if (!ctrl && onKey?.(e)) {
      e.preventDefault();
      return;
    }
    const digit = DIGITS.exec(e.code);
    if (digit && !ctrl && !e.shiftKey && !typesDigit(e.key, query)) {
      e.preventDefault();
      const n = Number(digit[1]);
      if (!e.repeat) pick(n - 1);
      return;
    }
    const down =
      (!ctrl && e.key === 'ArrowDown') ||
      (ctrl && (e.code === 'KeyJ' || e.code === 'KeyN')) ||
      (!query && !ctrl && e.key === (dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'));
    const up =
      (!ctrl && e.key === 'ArrowUp') ||
      (ctrl && (e.code === 'KeyK' || e.code === 'KeyP')) ||
      (!query && !ctrl && e.key === (dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft'));
    if ((down || up) && flat.length) {
      e.preventDefault();
      go(step(active, down ? 1 : -1));
      return;
    }
    if (e.key === 'Enter' && !ctrl) {
      e.preventDefault();
      if (!e.repeat) pick(active);
      return;
    }
    if (e.key === 'Backspace' && !query && onBack) {
      e.preventDefault();
      onBack();
    }
  };

  // How a Latin query was read as Arabic (cached): shown only when nothing matched, to explain it.
  const reading = arabicReading(query);
  let i = 0;
  return (
    <div className={[styles.menu, className].filter(Boolean).join(' ')}>
      <div className={styles.searchRow}>
        <label className={styles.search}>
          <Icon name="search" size={16} />
          <span className="visually-hidden">{label}</span>
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={`${base}-list`}
            aria-autocomplete="list"
            aria-activedescendant={flat.length ? optionId(active) : undefined}
            autoComplete="off"
            // The Latin scheme is case-sensitive (d ≠ D): a phone must not capitalise or correct it.
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={placeholder}
            value={query}
            onChange={(e) => {
              textEdited.current = true;
              onQuery(e.target.value);
            }}
            onKeyDown={onKeyDown}
          />
        </label>
        {searchAction}
      </div>
      {tools}
      <div id={`${base}-list`} role="listbox" aria-label={label} className={styles.groups}>
        {groups.map((g) =>
          g.options.length === 0 ? null : (
            // biome-ignore lint/a11y/useSemanticElements: option groups inside a listbox are role="group" (ARIA); a fieldset may not sit there.
            <div
              key={g.id}
              role="group"
              aria-labelledby={`${base}-${g.id}`}
              className={styles.group}
            >
              <div id={`${base}-${g.id}`} className={styles.groupHead}>
                {g.head ?? g.name}
              </div>
              <div
                dir={dir}
                className={layout === 'chips' ? styles.chips : styles.list}
                // Options rise in when the menu opens; results of a query appear at once.
                data-stagger={query ? undefined : ''}
              >
                {g.options.map((o, k) => {
                  const index = i++;
                  const on = index === active;
                  return (
                    // biome-ignore lint/a11y/useKeyWithClickEvents: keys go to the combobox field (aria-activedescendant); the option itself never takes focus.
                    <div
                      key={o.id}
                      id={optionId(index)}
                      role="option"
                      tabIndex={-1}
                      aria-selected={on}
                      aria-disabled={o.disabled || undefined}
                      aria-label={
                        o.name !== undefined
                          ? `${o.name}${o.current ? ', current' : ''}`
                          : undefined
                      }
                      data-current={o.current ? '' : undefined}
                      title={o.title}
                      lang={o.lang}
                      className={[styles.option, o.className, 'm-state m-press']
                        .filter(Boolean)
                        .join(' ')}
                      style={{ ...o.style, '--i': k } as CSSProperties}
                      {...o.data}
                      onMouseDown={(e) => e.preventDefault()}
                      onPointerMove={() => !on && !o.disabled && go(index)}
                      onClick={() => pick(index)}
                    >
                      {index < 9 && (
                        <Kbd
                          aria-hidden="true"
                          // 3 and 7 type, not pick, while a query is typed: no hint, same width.
                          className={[
                            styles.digit,
                            typesDigit(String(index + 1), query) && styles.digitOff,
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        >
                          {index + 1}
                        </Kbd>
                      )}
                      {o.label}
                      {o.current && (
                        <Icon
                          name="check"
                          size={16}
                          strokeWidth={2.25}
                          className={styles.current}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ),
        )}
        {flat.length === 0 && empty && <div className={styles.empty}>{empty}</div>}
        {flat.length === 0 && empty && reading && (
          <div className={styles.empty}>
            Read as{' '}
            <span lang="ar" dir="rtl">
              {reading}
            </span>
          </div>
        )}
      </div>
      {footer}
    </div>
  );
}
