import { G } from '@tarkeeb/core';

/** A written word and its current parts (texts that concatenate to it). */
export interface SplitWord {
  text: string;
  segments: { text: string }[];
}

import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Button } from '../ui/Button.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Kbd } from '../ui/Kbd.tsx';
import { staggerIndex } from '../ui/motion.ts';
import { SheetContent } from '../ui/Sheet.tsx';
import { Anchored } from './label/Anchored.tsx';
import styles from './SplitPopover.module.css';

const graphemes = new Intl.Segmenter('ar', { granularity: 'grapheme' });

/** Boundaries (grapheme offsets, 1..n-1) between the word's current parts. */
function boundariesOf(word: SplitWord, letters: string[]): number[] {
  const out: number[] = [];
  let chars = 0;
  let g = 0;
  let acc = 0;
  for (const s of word.segments.slice(0, -1)) {
    chars += s.text.length;
    while (g < letters.length && acc < chars) acc += (letters[g++] as string).length;
    out.push(g);
  }
  return out;
}

const partsFrom = (letters: string[], cuts: number[]) => {
  const bounds = [
    0,
    ...[...new Set(cuts)].filter((c) => c > 0 && c < letters.length).sort((a, b) => a - b),
    letters.length,
  ];
  return bounds.slice(1).map((end, i) => letters.slice(bounds[i], end).join(''));
};

export interface SplitPopoverProps {
  word: SplitWord;
  /** The diagram tile the desktop card points to; unused in the phone sheet. */
  anchor?: string;
  onSplit: (parts: string[]) => void;
  onClose: () => void;
  /** Presence state: the popover plays its exit after closing (§5d row 20). */
  state?: 'enter' | 'exit';
  /** In a phone's sheet (docs/HANDOFF-mobile.md §4d, frame C): the letter keys wrap, and Make
   * part goes straight on to the type step of the word's first part (`onClose` after the cut). */
  sheet?: boolean;
}

/** Split a word into parts by hand, letter by letter (Split frame). */
export function SplitPopover({
  word,
  anchor: anchorSelector = '',
  onSplit,
  onClose,
  state = 'enter',
  sheet = false,
}: SplitPopoverProps) {
  const letters = useMemo(
    () => [...graphemes.segment(word.text)].map((g) => g.segment),
    [word.text],
  );
  const n = letters.length;
  const cuts = useMemo(() => boundariesOf(word, letters), [word, letters]);
  const [made, setMade] = useState<number[][]>([]);
  // Selection is anchor..focus (grapheme indices). Starts on the last letter, the usual suffix.
  const [anchor, setAnchor] = useState(n - 1);
  const [focus, setFocus] = useState(n - 1);
  /** A press on a key: a finger's tap decides on release (tap the first letter, then the last);
   * moving onto another key makes it a drag across the letters, as a mouse's always is. */
  const press = useRef<{ from: number; finger: boolean; moved: boolean } | null>(null);
  /** The learner has tapped a letter (the preselected last letter doesn't count). */
  const tapped = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  // The desktop portal can mount its children after this component's first effects.
  const focusBody = useCallback((el: HTMLDivElement | null) => {
    root.current = el;
    el?.focus({ preventScroll: true });
  }, []);

  const from = Math.min(anchor, focus);
  const to = Math.max(anchor, focus);
  const newCuts = [from, to + 1].filter((c) => c > 0 && c < n && !cuts.includes(c));
  const preview = partsFrom(letters, [...cuts, from, to + 1]);
  const selectedText = letters.slice(from, to + 1).join('');

  // A tap on a key (§4d): the first tap marks one letter; a second on another letter makes the
  // range; a tap on the one marked letter, or a third tap, starts again.
  const tap = (i: number) => {
    const single = anchor === focus;
    if (!tapped.current || !single || anchor === i) {
      setAnchor(i);
      setFocus(i);
    } else {
      setAnchor(Math.min(anchor, i));
      setFocus(Math.max(anchor, i));
    }
    tapped.current = true;
  };
  const tapRef = useRef(tap);
  tapRef.current = tap;

  useEffect(() => {
    const up = () => {
      const p = press.current;
      press.current = null;
      if (p?.finger && !p.moved) tapRef.current(p.from);
    };
    const cancel = () => {
      press.current = null;
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, []);

  const onKeyDownPointer = (e: ReactPointerEvent<HTMLButtonElement>, i: number) => {
    e.preventDefault();
    const finger = e.pointerType !== 'mouse';
    // A finger's pointer is held by the key it landed on: let go of it, so the keys it moves
    // across hear it (a drag across the letters).
    if (finger && e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    press.current = { from: i, finger, moved: false };
    if (!finger) {
      setAnchor(i);
      setFocus(i);
    }
    root.current?.focus({ preventScroll: true });
  };
  const onKeyEnter = (i: number) => {
    const p = press.current;
    if (!p || i === p.from) return;
    p.moved = true;
    tapped.current = true;
    setAnchor(p.from);
    setFocus(i);
  };

  const makePart = () => {
    if (newCuts.length === 0) return;
    onSplit(partsFrom(letters, [...cuts, ...newCuts]));
    setMade((m) => [...m, newCuts]);
    // On a phone there is no Done: straight on to the type of the word's first part (§2a.6).
    if (sheet) onClose();
  };

  /** Merge the last two parts back: undo this session's last cut, else the last boundary. */
  const undoCut = () => {
    const last = made.at(-1) ?? (cuts.length ? [Math.max(...cuts)] : []);
    if (!last.length) return;
    onSplit(
      partsFrom(
        letters,
        cuts.filter((c) => !last.includes(c)),
      ),
    );
    setMade((m) => m.slice(0, -1));
  };

  const clamp = (i: number) => Math.max(0, Math.min(n - 1, i));
  const onKeyDown = (e: React.KeyboardEvent) => {
    // RTL: visually left is the next letter.
    const step = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
    if (step) {
      e.preventDefault();
      if (e.shiftKey) setFocus((f) => clamp(f + step));
      else {
        setAnchor(clamp(focus + step));
        setFocus(clamp(focus + step));
      }
    } else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      makePart();
    }
  };

  const keys = (
    <div
      dir="rtl"
      lang="ar"
      className={`${styles.keys} ${sheet ? styles.keysSheet : ''}`}
      data-stagger=""
    >
      {letters.map((l, i) => {
        const on = i >= from && i <= to;
        const cutBefore = i > 0 && cuts.includes(i);
        return (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: letters repeat; position is the identity.
            key={i}
            type="button"
            tabIndex={-1}
            aria-label={on ? `Selected: ${l}` : l}
            aria-pressed={on}
            className={[styles.key, on && styles.on, cutBefore && styles.cut, 'm-state']
              .filter(Boolean)
              .join(' ')}
            style={staggerIndex(i)}
            onPointerDown={(e) => onKeyDownPointer(e, i)}
            onPointerEnter={() => onKeyEnter(i)}
          >
            {l}
            {on && i === from && <span aria-hidden="true" className={styles.handleStart} />}
            {on && i === to && <span aria-hidden="true" className={styles.handleEnd} />}
          </button>
        );
      })}
    </div>
  );
  const selected = (
    <span className={styles.selected}>
      Selected:{' '}
      <bdi lang="ar" className={styles.selectedAr}>
        {selectedText}
      </bdi>{' '}
      · {to - from + 1} {to === from ? 'letter' : 'letters'}
    </span>
  );

  if (sheet) {
    return (
      <SheetContent
        label={`Split ${word.text} into parts`}
        state={state}
        kicker="Split into parts"
        title={word.text}
        onClose={onClose}
      >
        {/* biome-ignore lint/a11y/noStaticElementInteractions: keyboard model for the letter keys (Shift+←/→, Enter). */}
        <div ref={focusBody} tabIndex={-1} className={styles.sheetBody} onKeyDown={onKeyDown}>
          <p className={styles.hint}>
            Tap the first letter of a part, then its last. Dragging across the letters works too.
          </p>
          {keys}
          {selected}
          <div className={styles.sheetActions}>
            {cuts.length > 0 && (
              <Button variant="secondary" onClick={undoCut}>
                Undo cut
              </Button>
            )}
            <Button variant="primary" disabled={newCuts.length === 0} onClick={makePart}>
              Make part
            </Button>
          </div>
        </div>
      </SheetContent>
    );
  }

  return (
    <Anchored
      anchor={anchorSelector}
      label={`Split ${word.text} into parts`}
      width={G.splitPopover.width}
      className={styles.popover}
      onClose={onClose}
      state={state}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: keyboard model for the letter keys (Shift+←/→, Enter). */}
      <div ref={focusBody} tabIndex={-1} className={styles.body} onKeyDown={onKeyDown}>
        <div className={styles.header}>
          <div className={styles.headText}>
            <h2 className={styles.title}>Split into parts</h2>
            <p className={styles.hint}>
              Drag across letters to mark a part. Each part is labelled and linked on its own.
            </p>
          </div>
          <Button
            iconOnly
            aria-label="Close split"
            icon={<Icon name="close" />}
            onClick={onClose}
          />
        </div>

        <div className={styles.scroll}>
          <div className={styles.well}>
            {keys}
            {selected}
          </div>

          <div className={styles.row}>
            <span className={styles.caption}>Parts after this cut</span>
            <div dir="rtl" className={styles.preview}>
              {preview.map((part, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: parts are positional.
                <span key={i} className={styles.previewItem}>
                  {i > 0 && (
                    <span aria-hidden="true" className={styles.plus}>
                      +
                    </span>
                  )}
                  <span
                    lang="ar"
                    className={`${styles.part} ${part === selectedText ? styles.partOn : ''}`}
                  >
                    {part}
                  </span>
                </span>
              ))}
            </div>
          </div>

          <div className={styles.example}>
            <span className={styles.hint}>Prefixes split the same way</span>
            <span dir="rtl" lang="ar" className={styles.exampleAr}>
              <span>وَبِالقَلَمِ</span>
              <span aria-hidden="true" className={styles.plus}>
                ←
              </span>
              <span>وَ</span>
              <span aria-hidden="true" className={styles.plus}>
                +
              </span>
              <span>بِ</span>
              <span aria-hidden="true" className={styles.plus}>
                +
              </span>
              <span>القَلَمِ</span>
            </span>
          </div>
        </div>

        <div className={styles.footer}>
          <span className={styles.keysHint}>
            <Kbd>Shift</Kbd>
            <Kbd>←</Kbd>
            <Kbd>→</Kbd>
            <span>adjust the selection</span>
          </span>
          <div className={styles.actions}>
            <Button variant="secondary" disabled={cuts.length === 0} onClick={undoCut}>
              Undo cut
            </Button>
            <Button variant="primary" disabled={newCuts.length === 0} onClick={makePart}>
              Make part
              <Kbd onInk>Enter</Kbd>
            </Button>
          </div>
        </div>
      </div>
    </Anchored>
  );
}
