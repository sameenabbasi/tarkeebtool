import type { Part } from '@tarkeeb/core';
import { useLayoutEffect, useRef } from 'react';
import { useSettings } from '../../app/settings.ts';
import { useTouch } from '../../ui/breakpoints.ts';
import { Icon } from '../../ui/Icon.tsx';
import { Kbd } from '../../ui/Kbd.tsx';
import { Latin } from '../../ui/Latin.tsx';
import styles from './LabelPopover.module.css';
import { canLeaveOut, canSplitPart } from './labelFlow.ts';
import { dispatch } from './runtime.ts';
import { ROOT_TYPES, rootLabel } from './wordTypes.tsx';

export function TypeStep({
  part,
  active,
  reviewing,
}: {
  part: Part;
  active: boolean;
  reviewing: boolean;
}) {
  const group = useRef<HTMLFieldSetElement>(null);
  const touch = useTouch();
  const translit = useSettings((s) => s.transliteration);
  useLayoutEffect(() => {
    if (active) group.current?.focus({ preventScroll: true });
  }, [active]);

  return (
    <fieldset
      ref={group}
      aria-label="Word type"
      tabIndex={-1}
      dir="rtl"
      className={styles.types}
      onKeyDown={(e) => {
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing)
          return;
        const wordType = ROOT_TYPES.find(
          (_, i) => e.code === `Digit${i + 1}` || e.code === `Numpad${i + 1}`,
        );
        if (wordType && !e.shiftKey) {
          e.preventDefault();
          if (!e.repeat) dispatch({ type: 'PICK_TYPE', wordType });
        } else if (!reviewing && e.code === 'KeyS' && canSplitPart(part)) {
          e.preventDefault();
          dispatch({ type: 'SPLIT' });
        } else if (e.key === ' ' && e.target === e.currentTarget && canLeaveOut(part)) {
          e.preventDefault();
          dispatch({ type: 'LEAVE_OUT' });
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          const buttons = Array.from(e.currentTarget.querySelectorAll('button'));
          const i = e.target instanceof HTMLButtonElement ? buttons.indexOf(e.target) : -1;
          const direction = e.key === 'ArrowLeft' ? 1 : -1;
          const next = i === -1 ? 0 : (i + direction + buttons.length) % buttons.length;
          buttons[next]?.focus();
        }
      }}
    >
      {ROOT_TYPES.map((type, i) => (
        <button
          key={type}
          type="button"
          lang="ar"
          className={`${styles.type} m-state m-press`}
          aria-keyshortcuts={String(i + 1)}
          aria-pressed={part.type === type}
          onClick={() => dispatch({ type: 'PICK_TYPE', wordType: type })}
        >
          {!touch && (
            <Kbd aria-hidden="true" className={styles.typeKey}>
              {i + 1}
            </Kbd>
          )}
          {part.type === type && (
            <Icon name="check" size={16} strokeWidth={2.25} className={styles.typeRecorded} />
          )}
          {translit ? (
            <span className={styles.typeStack}>
              <span>{rootLabel(type)}</span>
              <Latin text={rootLabel(type)} on />
            </span>
          ) : (
            rootLabel(type)
          )}
        </button>
      ))}
    </fieldset>
  );
}
