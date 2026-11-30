import { attributeGroups } from '@tarkeeb/core';
import type { Mode } from './keymap.ts';
import styles from './ModePill.module.css';

/** «الصرف»: the registry's name for the ṣarf section, which the pass records. */
const SARF = () => attributeGroups().find((g) => g.id === 'sarf')?.ar ?? '';

/**
 * The cursor's mode, in the card header (A · Vim): NORMAL · VISUAL (2) · RELATE ذَهَبْ → ? · FILL
 * مجرور · HINTS · «الصرف» WORD FORMS 3/7 (the ṣarf pass). A status region, so a mode change is
 * announced; colour is never the only signal (the word names the mode).
 */
export function ModePill({
  mode,
  count = 0,
  source,
  slot,
  form,
  className,
}: {
  mode: Mode;
  className?: string;
  /** Visual: how many nodes are selected. */
  count?: number;
  /** Relate: the source's text. */
  source?: string | null;
  /** Fill: the slot's role. */
  slot?: string | null;
  /** Form: the word's place among the words the pass visits (never the sentence's progress). */
  form?: { n: number; m: number };
}) {
  if (mode === 'form') {
    return (
      <span
        role="status"
        className={[styles.pill, 'm-state', className].filter(Boolean).join(' ')}
        data-mode={mode}
      >
        <bdi lang="ar" className={styles.ar}>
          {SARF()}
        </bdi>
        <span className={styles.name}>· WORD FORMS</span>
        {form && form.m > 0 && (
          <span className={styles.extra}>
            {form.n}/{form.m}
          </span>
        )}
      </span>
    );
  }
  return (
    <span
      role="status"
      className={[styles.pill, 'm-state', className].filter(Boolean).join(' ')}
      data-mode={mode}
    >
      <span className={styles.name}>{mode.toUpperCase()}</span>
      {mode === 'visual' && <span className={styles.extra}>({count})</span>}
      {mode === 'relate' && (
        <span className={styles.extra}>
          {source && (
            <bdi lang="ar" className={styles.ar}>
              {source}
            </bdi>
          )}{' '}
          → ?
        </span>
      )}
      {mode === 'fill' && slot && (
        <bdi lang="ar" className={styles.ar}>
          {slot}
        </bdi>
      )}
    </span>
  );
}

/**
 * On a phone the pill becomes this chip above the action bar (docs/HANDOFF-mobile.md §3a, frame F):
 * while picking, "PICKING (2)" · Preset… · Cancel · Group them (from two picks); in relate, fill
 * and hints, the mode's text and Cancel. Its caption is the status region the pill was.
 */
export function ModeChip({
  mode,
  picking,
  count = 0,
  source,
  slot,
  state,
  onCancel,
  onPreset,
  onGroup,
}: {
  mode: Mode;
  /** Words are being picked for a group (VISUAL, or the Group tool waiting). */
  picking: boolean;
  count?: number;
  source?: string | null;
  slot?: string | null;
  /** Presence (mobile §5 row 50). */
  state: 'enter' | 'exit';
  onCancel: () => void;
  onPreset: () => void;
  onGroup: () => void;
}) {
  return (
    <div
      role="toolbar"
      aria-label={picking ? 'Picking words' : `${mode} mode`}
      data-motion="chip"
      data-state={state}
      data-mode-chip=""
      inert={state === 'exit'}
      className={styles.chip}
    >
      <span role="status" className={styles.chipCaption}>
        {picking ? (
          <span className={styles.name}>PICKING ({count})</span>
        ) : (
          <>
            <span className={styles.name}>{mode.toUpperCase()}</span>
            {mode === 'relate' && (
              <span className={styles.extra}>
                {source && (
                  <bdi lang="ar" className={styles.ar}>
                    {source}
                  </bdi>
                )}{' '}
                → ?
              </span>
            )}
            {mode === 'fill' && slot && (
              <bdi lang="ar" className={styles.ar}>
                {slot}
              </bdi>
            )}
          </>
        )}
      </span>
      {picking && (
        <button
          type="button"
          className={`${styles.chipText} m-press`}
          disabled={count === 0}
          onClick={onPreset}
        >
          Preset…
        </button>
      )}
      <button type="button" className={`${styles.chipText} m-press`} onClick={onCancel}>
        Cancel
      </button>
      {picking && (
        <button
          type="button"
          className={`${styles.chipGroup} m-state m-press`}
          disabled={count < 2}
          onClick={onGroup}
        >
          Group them
        </button>
      )}
    </div>
  );
}
